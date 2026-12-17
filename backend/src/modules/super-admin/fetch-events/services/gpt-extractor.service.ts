import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { EventCandidate } from './event-candidate.types';
import {
  type UniversityIngestionWindow,
  universityEventRangeOverlapsWindow,
} from './university-events-timezone.service';
import { isOpenAiBillingExhausted, toOpenAiUserError } from './openai-error.util';

export interface ExtractedEvent {
  title: string;
  description?: string;
  summary?: string;
  startDate?: string | null;
  endDate?: string | null;
  rawDateText?: string;
  rawTimeText?: string;
  venue?: string;
  organizer?: string;
  category?: string;
  tags?: string[];
  registrationLink?: string;
  imageUrl?: string;
  detailUrl?: string;
  contactInfo?: string;
  /** Model-side QA score 0–100 (merged with local heuristics before persist). */
  modelQaScore?: number;
}

export interface ValidateCandidatesContext {
  universityName: string;
  sourceUrl: string;
  timeZone: string;
  todayLocalYmd: string;
  firstDayInclusiveLocal: string;
  lastDayInclusiveLocal: string;
  ingestionStartUtc: string;
  ingestionEndExclusiveUtc: string;
  candidates: EventCandidate[];
}

interface ExtractRequestContext {
  universityName: string;
  sourceUrl: string;
  cleanedText: string;
  candidateImages: string[];
  detailLinks: string[];
  timeZone: string;
  todayLocalYmd: string;
  firstDayLocalYmd: string;
  lastDayLocalYmd: string;
  ingestionStartUtcIso: string;
  ingestionEndExclusiveUtcIso: string;
  chunkIndex?: number;
  chunkTotal?: number;
}

const ALLOWED_CATEGORIES = [
  'Academic',
  'Cultural',
  'Sports',
  'Technical',
  'Workshop',
  'Festival',
  'Conference',
  'Seminar',
  'Webinar',
  'Other',
];

/** Fallback full-page path only when parser yields too few candidates. */
const MAX_TEXT_CHARS = 10_000;
const VALIDATE_BATCH_SIZE = 10;
const MAX_CANDIDATE_BLOCK = 600;
/** Cap model output so listings stay short and JSON fits in max_tokens. */
const EXTRACT_MAX_OUT_TOKENS = 8192;
const VALIDATE_MAX_OUT_TOKENS = 6144;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function parseRetryAfterSecondsFromMessage(message: string): number | null {
  const m =
    message.match(/try again in ([\d.]+)\s*s\b/i) ||
    message.match(/retry after ([\d.]+)\s*s\b/i);
  if (!m) return null;
  const sec = parseFloat(m[1]);
  return Number.isFinite(sec) && sec >= 0 ? sec : null;
}

/**
 * Parse `{"events":[...]}`; if the model truncated mid-string, keep every complete
 * object already closed inside the array (common when finish_reason=length).
 */
function parseEventsJson(content: string): unknown[] {
  const trimmed = content.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed) as { events?: unknown };
    return Array.isArray(parsed.events) ? parsed.events : [];
  } catch {
    // fall through to salvage
  }

  const start = trimmed.indexOf('"events"');
  if (start < 0) return [];
  const arrStart = trimmed.indexOf('[', start);
  if (arrStart < 0) return [];

  const events: unknown[] = [];
  let i = arrStart + 1;
  while (i < trimmed.length) {
    while (i < trimmed.length && /[\s,]/.test(trimmed[i])) i += 1;
    if (i >= trimmed.length || trimmed[i] === ']') break;
    if (trimmed[i] !== '{') break;

    let depth = 0;
    let inStr = false;
    let esc = false;
    let end = -1;
    for (let j = i; j < trimmed.length; j++) {
      const ch = trimmed[j];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') {
        inStr = true;
        continue;
      }
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          end = j;
          break;
        }
      }
    }
    if (end < 0) break;
    const slice = trimmed.slice(i, end + 1);
    try {
      events.push(JSON.parse(slice));
    } catch {
      // skip malformed object
    }
    i = end + 1;
  }
  return events;
}

@Injectable()
export class GptExtractorService {
  private readonly logger = new Logger(GptExtractorService.name);
  private openai: OpenAI | null = null;
  private readonly extractModel: string;

  constructor(private readonly config: ConfigService) {
    const fromEnv = this.config.get<string>('OPENAI_UNIVERSITY_EXTRACT_MODEL')?.trim();
    this.extractModel = fromEnv && fromEnv.length > 0 ? fromEnv : 'gpt-4.1-mini';
    const apiKey = this.config.get<string>('OPENAI_API_KEY');
    if (apiKey) {
      this.openai = new OpenAI({ apiKey });
      this.logger.log(`University event extraction using model: ${this.extractModel}`);
    } else {
      this.logger.warn('OPENAI_API_KEY not set — GPT extraction will fail until configured.');
    }
    this.logger.log(
      'University event sync window: today through end of current month in UNIVERSITY_EVENTS_TIMEZONE (default America/New_York)',
    );
  }

  isReady(): boolean {
    return this.openai !== null;
  }

  /**
   * Parser-first path: GPT validates / normalizes pre-extracted rows only (small JSON payloads).
   */
  async validateCandidates(ctx: ValidateCandidatesContext): Promise<ExtractedEvent[]> {
    if (!this.openai) {
      throw new Error('OpenAI API key is not configured. Set OPENAI_API_KEY in .env');
    }
    if (ctx.candidates.length === 0) return [];

    const firstDay = ctx.firstDayInclusiveLocal;
    const lastDay = ctx.lastDayInclusiveLocal;
    const winSlice: Pick<UniversityIngestionWindow, 'timeZone' | 'firstDayInclusive' | 'lastDayInclusive'> = {
      timeZone: ctx.timeZone,
      firstDayInclusive: firstDay,
      lastDayInclusive: lastDay,
    };

    const batches: EventCandidate[][] = [];
    for (let i = 0; i < ctx.candidates.length; i += VALIDATE_BATCH_SIZE) {
      batches.push(ctx.candidates.slice(i, i + VALIDATE_BATCH_SIZE));
    }

    const out: ExtractedEvent[] = [];
    const maxRetries = Math.min(
      12,
      Math.max(1, Number(this.config.get('OPENAI_EXTRACT_MAX_RETRIES')) || 6),
    );
    const baseDelayMs = Math.max(
      500,
      Number(this.config.get('OPENAI_EXTRACT_BASE_DELAY_MS')) || 2500,
    );

    for (const batch of batches) {
      const payload = batch.map((c) => ({
        id: c.id,
        title: c.title,
        rawBlockText: c.rawBlockText.slice(0, MAX_CANDIDATE_BLOCK),
        rawDateText: c.rawDateText || '',
        rawTimeText: c.rawTimeText || '',
        detailUrl: c.detailUrl || '',
        imageUrl: c.imageUrl || '',
        sourcePageUrl: c.sourcePageUrl,
      }));

      const systemPrompt = `You validate and structure pre-extracted university EVENT candidates from HTML parsers (you do NOT see full web pages).

Output ONLY valid JSON: {"events":[...]}.

Each event MUST use this shape:
{
  "title": string,
  "description": string,      // ≤ 280 chars
  "summary": string,          // ≤ 140 chars
  "startDate": string|null,   // ISO 8601 — REQUIRED for every kept row
  "endDate": string|null,
  "rawDateText": string,
  "rawTimeText": string,
  "venue": string,
  "organizer": string,
  "category": one of ${JSON.stringify(ALLOWED_CATEGORIES)},
  "tags": string[],
  "registrationLink": string,
  "imageUrl": string,
  "detailUrl": string,
  "contactInfo": string,
  "qaScore": number           // 0-100 extraction confidence for THIS row
}

Rules:
- ONLY output real events whose **date range** overlaps **today through end of the current month** (${firstDay} through ${lastDay}) in ${ctx.timeZone} (INGESTION_*_UTC bounds define that window).
- Multi-day programs **must** set both startDate and **endDate** (last day inclusive). KEEP spans that started before today if endDate is still today or later (e.g. Nov 12–Dec 22).
- DROP events that already fully ended before today (e.g. a Dec 5-only listing). DROP next-month teasers, archived items, navigation, jobs, news, or undated non-events.
- Every kept row MUST have a non-null parseable startDate; keep only if **startDate…endDate** overlaps ${firstDay}…${lastDay}.
- Keep description ≤ 280 chars and summary ≤ 140 chars (plain text, no HTML). Prefer empty string over long prose.
- Prefer detailUrl/imageUrl from the candidate when they look correct; use absolute http(s) URLs only.
- Merge obvious duplicates (same event repeated) into one richer row.
- Do NOT invent events that are not supported by the candidate list.
- qaScore: high when title, date, detailUrl are solid; low when fields are missing or ambiguous.
- Respond with compact VALID JSON only — no markdown, no code fences.`;

      const userPrompt = `UNIVERSITY: ${ctx.universityName}
SOURCE_URL: ${ctx.sourceUrl}
TIME_ZONE: ${ctx.timeZone}
TODAY_LOCAL (${ctx.timeZone}): ${ctx.todayLocalYmd}
FIRST_DAY_LOCAL_INCLUSIVE: ${firstDay}
LAST_DAY_LOCAL_INCLUSIVE: ${lastDay}
INGESTION_START_UTC: ${ctx.ingestionStartUtc}
INGESTION_END_EX_UTC: ${ctx.ingestionEndExclusiveUtc}

PARSER_CANDIDATES_JSON:
${JSON.stringify({ candidates: payload })}`;

      let response: OpenAI.Chat.ChatCompletion | undefined;
      let lastErr: unknown;
      for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
          response = await this.openai.chat.completions.create({
            model: this.extractModel,
            temperature: 0.05,
            max_tokens: VALIDATE_MAX_OUT_TOKENS,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          });
          break;
        } catch (err) {
          lastErr = err;
          if (isOpenAiBillingExhausted(err)) {
            throw toOpenAiUserError(err);
          }
          if (!this.isRetryableRateLimit(err) || attempt === maxRetries - 1) {
            throw toOpenAiUserError(err);
          }
          const msg = err instanceof Error ? err.message : String(err);
          const fromBody = parseRetryAfterSecondsFromMessage(msg);
          const backoffMs = fromBody != null ? Math.ceil(fromBody * 1000) + 400 : baseDelayMs * Math.pow(2, attempt);
          const capped = Math.min(backoffMs, 120_000);
          this.logger.warn(
            `OpenAI rate limit / transient (${attempt + 1}/${maxRetries}), waiting ${capped}ms — ${msg.slice(0, 200)}`,
          );
          await sleep(capped);
        }
      }

      if (!response) throw toOpenAiUserError(lastErr);

      const choice = response.choices[0];
      const content = choice?.message?.content?.trim();
      if (!content) continue;
      if (choice?.finish_reason === 'length') {
        this.logger.warn(
          `validateCandidates truncated (finish_reason=length) for ${ctx.sourceUrl}; salvaging complete events`,
        );
      }

      const rawEvents = parseEventsJson(content);
      if (rawEvents.length === 0 && content.length > 40) {
        this.logger.warn(
          `validateCandidates parse failed for ${ctx.sourceUrl}: no complete events in ${content.length}-char response`,
        );
      }
      for (const raw of rawEvents) {
        const e = this.coerce(raw, { sourceUrl: ctx.sourceUrl } as ExtractRequestContext);
        if (!e) continue;
        if (!this.extractedOverlapsWindow(e, winSlice)) continue;
        out.push(e);
      }
    }

    return out;
  }

  /** Legacy fallback: condensed page text when parser coverage is too thin. */
  async extract(ctx: ExtractRequestContext): Promise<ExtractedEvent[]> {
    if (!this.openai) {
      throw new Error('OpenAI API key is not configured. Set OPENAI_API_KEY in .env');
    }

    const trimmed = ctx.cleanedText.slice(0, MAX_TEXT_CHARS);
    const candidateImagesBlock = ctx.candidateImages.slice(0, 20).join('\n');
    const detailLinksBlock = ctx.detailLinks.slice(0, 30).join('\n');

    const firstDay = ctx.firstDayLocalYmd;
    const latestDay = ctx.lastDayLocalYmd;
    const winSlice: Pick<UniversityIngestionWindow, 'timeZone' | 'firstDayInclusive' | 'lastDayInclusive'> = {
      timeZone: ctx.timeZone,
      firstDayInclusive: firstDay,
      lastDayInclusive: latestDay,
    };

    const chunkNote =
      ctx.chunkIndex && ctx.chunkTotal && ctx.chunkTotal > 1
        ? `\n- This is crawl chunk ${ctx.chunkIndex} of ${ctx.chunkTotal} from the same listing URL. Extract every event visible in THIS chunk only (other chunks are processed separately).`
        : '';

    const systemPrompt = `You are an information extraction engine. You read cleaned LISTING text (not raw HTML) and return ONLY university or organization EVENT listings as STRICT JSON.

Rules:
- Output an object with shape: {"events": [...]}.
- Each event item shape:
  {
    "title": string,
    "description": string,   // ≤ 280 chars
    "summary": string,       // ≤ 140 chars
    "startDate": string|null,
    "endDate": string|null,
    "rawDateText": string,
    "rawTimeText": string,
    "venue": string,
    "organizer": string,
    "category": one of ${JSON.stringify(ALLOWED_CATEGORIES)},
    "tags": string[],
    "registrationLink": string,
    "imageUrl": string,
    "detailUrl": string,
    "contactInfo": string,
    "qaScore": number
  }
- ONLY include events whose **date range** overlaps **today through end of the current month** in ${ctx.timeZone} (local days ${firstDay} through ${latestDay} inclusive).
- Use startDate for the first day and **endDate for the last day** when multi-day (e.g. Nov 12–Dec 22). KEEP if start is past but endDate is still today or later.
- DROP events that already fully ended before today. When the listing is a single day, omit endDate or set it equal to that day.
- When inferring partial dates, prefer interpretations consistent with ${ctx.timeZone}.
- startDate is REQUIRED for every emitted row.
- Keep description ≤ 280 chars and summary ≤ 140 chars. Prefer empty string over long prose.
- Prefer at most ~12 events per response; skip weak/ambiguous rows rather than overflowing output.
- qaScore 0-100 reflects how confident you are in title + date + detailUrl.
- Do NOT invent events. If none, return {"events":[]}.
- PAGE_CONTENT may include "=== PAGE: <url> ===" blocks; dedupe repeated events across blocks.
- Use absolute URLs only.
- Respond with compact VALID JSON only — no markdown, no prose, no code fences.${chunkNote}`;

    const userPrompt = `UNIVERSITY: ${ctx.universityName}
SOURCE_URL: ${ctx.sourceUrl}
TIME_ZONE: ${ctx.timeZone}
TODAY_LOCAL (${ctx.timeZone}): ${ctx.todayLocalYmd}
FIRST_DAY_LOCAL_INCLUSIVE: ${firstDay}
LAST_DAY_LOCAL_INCLUSIVE: ${latestDay}
INGESTION_START_UTC: ${ctx.ingestionStartUtcIso}
INGESTION_END_EX_UTC: ${ctx.ingestionEndExclusiveUtcIso}

CANDIDATE_IMAGES:
${candidateImagesBlock || '(none)'}

DETAIL_LINKS:
${detailLinksBlock || '(none)'}

PAGE_CONTENT:
${trimmed}`;

    const maxOutTokens = Math.min(
      EXTRACT_MAX_OUT_TOKENS,
      Math.max(3200, Math.floor(trimmed.length / 6) + 1600),
    );

    const maxRetries = Math.min(
      12,
      Math.max(1, Number(this.config.get('OPENAI_EXTRACT_MAX_RETRIES')) || 6),
    );
    const baseDelayMs = Math.max(
      500,
      Number(this.config.get('OPENAI_EXTRACT_BASE_DELAY_MS')) || 2500,
    );

    let response: OpenAI.Chat.ChatCompletion | undefined;
    let lastErr: unknown;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        response = await this.openai.chat.completions.create({
          model: this.extractModel,
          temperature: 0.1,
          max_tokens: maxOutTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        });
        break;
      } catch (err) {
        lastErr = err;
        if (isOpenAiBillingExhausted(err)) {
          throw toOpenAiUserError(err);
        }
        if (!this.isRetryableRateLimit(err) || attempt === maxRetries - 1) {
          throw toOpenAiUserError(err);
        }
        const msg = err instanceof Error ? err.message : String(err);
        const fromBody = parseRetryAfterSecondsFromMessage(msg);
        const backoffMs = fromBody != null ? Math.ceil(fromBody * 1000) + 400 : baseDelayMs * Math.pow(2, attempt);
        const capped = Math.min(backoffMs, 120_000);
        this.logger.warn(
          `OpenAI rate limit / transient (${attempt + 1}/${maxRetries}), waiting ${capped}ms — ${msg.slice(0, 200)}`,
        );
        await sleep(capped);
      }
    }

    if (!response) throw toOpenAiUserError(lastErr);

    const choice = response.choices[0];
    const content = choice?.message?.content?.trim();
    if (!content) return [];
    if (choice?.finish_reason === 'length') {
      this.logger.warn(
        `Extract truncated (finish_reason=length) for ${ctx.sourceUrl}; salvaging complete events`,
      );
    }

    const rawEvents = parseEventsJson(content);
    if (rawEvents.length === 0) {
      if (content.length > 40) {
        this.logger.warn(
          `Failed to parse GPT response for ${ctx.sourceUrl}: no complete events in ${content.length}-char response`,
        );
      }
      return [];
    }
    return rawEvents
      .map((raw) => this.coerce(raw, ctx))
      .filter((e): e is ExtractedEvent => e !== null)
      .filter((e) => this.extractedOverlapsWindow(e, winSlice));
  }

  private coerce(raw: unknown, ctx: ExtractRequestContext): ExtractedEvent | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;

    const title = this.str(r.title);
    if (!title) return null;

    const category = (() => {
      const c = this.str(r.category);
      return ALLOWED_CATEGORIES.includes(c) ? c : 'Other';
    })();

    const tags = Array.isArray(r.tags)
      ? (r.tags as unknown[])
          .map((t) => this.str(t))
          .filter((t) => t.length > 0)
          .slice(0, 4)
      : [];

    const detailUrl = this.str(r.detailUrl) || ctx.sourceUrl;

    let modelQaScore: number | undefined;
    const qs = r.qaScore ?? r.confidence;
    if (typeof qs === 'number' && Number.isFinite(qs)) {
      modelQaScore = Math.max(0, Math.min(100, Math.round(qs)));
    }

    return {
      title: title.slice(0, 500),
      description: this.str(r.description).slice(0, 800) || undefined,
      summary: this.str(r.summary).slice(0, 280) || undefined,
      startDate: this.iso(r.startDate),
      endDate: this.iso(r.endDate),
      rawDateText: this.str(r.rawDateText).slice(0, 255) || undefined,
      rawTimeText: this.str(r.rawTimeText).slice(0, 255) || undefined,
      venue: this.str(r.venue).slice(0, 500) || undefined,
      organizer: this.str(r.organizer).slice(0, 500) || undefined,
      category,
      tags,
      registrationLink: this.str(r.registrationLink).slice(0, 2048) || undefined,
      imageUrl: this.str(r.imageUrl).slice(0, 2048) || undefined,
      detailUrl: detailUrl.slice(0, 2048),
      contactInfo: this.str(r.contactInfo).slice(0, 500) || undefined,
      modelQaScore,
    };
  }

  private str(v: unknown): string {
    if (typeof v !== 'string') return '';
    return v.trim();
  }

  private iso(v: unknown): string | null {
    const s = this.str(v);
    if (!s) return null;
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }

  private extractedOverlapsWindow(
    e: ExtractedEvent,
    win: Pick<UniversityIngestionWindow, 'timeZone' | 'firstDayInclusive' | 'lastDayInclusive'>,
  ): boolean {
    if (!e.startDate) return false;
    const s = new Date(e.startDate);
    if (isNaN(s.getTime())) return false;
    const end = e.endDate ? new Date(e.endDate) : null;
    if (end != null && isNaN(end.getTime())) return false;
    return universityEventRangeOverlapsWindow(s, end, win);
  }

  /** Keep rows whose local date range overlaps the sync window (today → month-end) in `win`. */
  filterExtractedByIngestionWindow(events: ExtractedEvent[], win: UniversityIngestionWindow): ExtractedEvent[] {
    return events.filter((e) => this.extractedOverlapsWindow(e, win));
  }

  private isRetryableRateLimit(err: unknown): boolean {
    if (isOpenAiBillingExhausted(err)) return false;
    if (!err || typeof err !== 'object') return false;
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status === 429) return true;
    if (e.status === 503) return true;
    const msg = (e.message || '').toLowerCase();
    if (msg.includes('rate_limit') || msg.includes('rate limit')) return true;
    if (msg.includes('too many requests')) return true;
    return false;
  }
}
