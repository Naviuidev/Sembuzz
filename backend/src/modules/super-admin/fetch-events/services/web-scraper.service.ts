import { createHash } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PlaywrightRendererService } from './playwright-renderer.service';
import { EventCandidateExtractorService } from './event-candidate-extractor.service';
import type { EventCandidate } from './event-candidate.types';

export interface ScrapedPage {
  url: string;
  cleanedText: string;
  candidateImages: string[];
  detailLinks: string[];
  htmlLength: number;
  /** Parser-extracted rows (JSON-LD, time anchors, articles) — primary GPT input. */
  eventCandidates?: EventCandidate[];
}

const USER_AGENT =
  'Mozilla/5.0 (compatible; SembuzzEventsBot/1.0; +https://sembuzz.com/bot)';

const SCRAPE_TIMEOUT_MS = 25_000;
/** Cap download size to limit RAM (several regex passes allocate multiple large strings). */
const MAX_HTML_BYTES = 1_500_000; // 1.5 MB
/** Hard cap on string length inside `clean()` before heavy regex work. */
const MAX_HTML_CHARS_CLEAN = 1_200_000;
/** Pagination/category links usually live in header + footer; avoid scanning multi‑MB single lines. */
const MAX_HTML_CHARS_LINK_SCAN = 500_000;
const MAX_ANCHOR_SCAN_ITERATIONS = 4_000;

const DEFAULT_CRAWL_MAX_PAGES = 60;
const DEFAULT_CRAWL_DELAY_MS = 100;
const DEFAULT_MAX_DETAIL_PREFETCH = 40;
const DEFAULT_CRAWL_FETCH_PARALLEL = 4;

/**
 * Minimal-dependency HTML scraper. Uses Node `fetch`, strips noise via regex,
 * and produces a compact text representation suitable for GPT input.
 *
 * `crawlFromSeed` walks same-origin links (pagination, categories, archives)
 * up to UNIVERSITY_CRAWL_MAX_PAGES so listing URLs can be processed end-to-end.
 * Optional Playwright (UNIVERSITY_PLAYWRIGHT=1) re-fetches thin JS shells after the static pass.
 */
@Injectable()
export class WebScraperService {
  private readonly logger = new Logger(WebScraperService.name);
  private readonly crawlMaxPages: number;
  private readonly crawlDelayMs: number;
  private readonly maxDetailPrefetch: number;
  private readonly crawlFetchParallel: number;

  constructor(
    private readonly config: ConfigService,
    private readonly playwright: PlaywrightRendererService,
    private readonly eventCandidates: EventCandidateExtractorService,
  ) {
    const max = Number(this.config.get('UNIVERSITY_CRAWL_MAX_PAGES'));
    this.crawlMaxPages = Number.isFinite(max) && max > 0 ? Math.min(max, 200) : DEFAULT_CRAWL_MAX_PAGES;
    const d = Number(this.config.get('UNIVERSITY_CRAWL_DELAY_MS'));
    this.crawlDelayMs = Number.isFinite(d) && d >= 0 ? Math.min(d, 5000) : DEFAULT_CRAWL_DELAY_MS;
    const md = Number(this.config.get('UNIVERSITY_CRAWL_MAX_DETAIL_PAGES'));
    this.maxDetailPrefetch =
      Number.isFinite(md) && md > 0 ? Math.min(md, 120) : DEFAULT_MAX_DETAIL_PREFETCH;
    const fp = Number(this.config.get('UNIVERSITY_CRAWL_FETCH_PARALLEL'));
    this.crawlFetchParallel =
      Number.isFinite(fp) && fp >= 1 ? Math.min(fp, 12) : DEFAULT_CRAWL_FETCH_PARALLEL;
  }

  async fetchAndClean(url: string): Promise<ScrapedPage> {
    const norm = this.normalizeUrl(url) || url;
    try {
      const host = new URL(norm).hostname;
      if (this.isPresenceIoHost(host)) {
        const fromJson = await this.tryBuildPageFromPresenceJson(norm);
        if (fromJson) return fromJson;
      }
    } catch {
      // fall through to HTML
    }
    const html = await this.fetchHtml(url);
    return this.clean(url, html);
  }

  /**
   * Breadth-first crawl starting at `seedUrl`, same hostname only.
   * Enqueues listing-like URLs (pagination query params, /events/, /calendar/, categories, rel=next).
   */
  async crawlFromSeed(seedUrl: string): Promise<ScrapedPage[]> {
    const seedNorm = this.normalizeUrl(seedUrl);
    if (!seedNorm) return [await this.fetchAndClean(seedUrl)];

    let seedParsed: URL;
    try {
      seedParsed = new URL(seedNorm);
    } catch {
      return [await this.fetchAndClean(seedUrl)];
    }

    // Presence.io is an Angular SPA; use the public JSON API instead of crawling empty shells.
    if (this.isPresenceIoHost(seedParsed.hostname)) {
      const fromJson = await this.tryBuildPageFromPresenceJson(seedNorm);
      if (fromJson) {
        this.logger.log(
          `Presence.io JSON feed for ${seedParsed.hostname}: ${fromJson.cleanedText.length} chars, ${(fromJson.eventCandidates ?? []).length} candidate(s)`,
        );
        return [fromJson];
      }
      this.logger.warn(
        `Presence.io JSON feed failed for ${seedParsed.hostname}; falling back to HTML crawl (likely empty without Playwright)`,
      );
    }

    const visited = new Set<string>();
    const queued = new Set<string>();
    const queue: string[] = [];
    const pages: ScrapedPage[] = [];
    let detailPrefetchRemaining = this.maxDetailPrefetch;

    const enqueue = (raw: string) => {
      const n = this.normalizeUrl(raw);
      if (!n) return;
      let u: URL;
      try {
        u = new URL(n);
      } catch {
        return;
      }
      if (u.hostname !== seedParsed.hostname) return;
      if (visited.has(n) || queued.has(n)) return;
      queued.add(n);
      queue.push(n);
    };

    enqueue(seedNorm);

    while (queue.length > 0 && pages.length < this.crawlMaxPages) {
      const batchNorms: string[] = [];
      while (
        queue.length > 0 &&
        batchNorms.length < this.crawlFetchParallel &&
        pages.length + batchNorms.length < this.crawlMaxPages
      ) {
        const url = queue.shift()!;
        const norm = this.normalizeUrl(url);
        if (!norm || visited.has(norm)) continue;
        visited.add(norm);
        queued.delete(norm);
        batchNorms.push(norm);
      }
      if (batchNorms.length === 0) break;

      const htmlResults = await Promise.all(
        batchNorms.map(async (norm) => {
          try {
            return { norm, html: await this.fetchHtml(norm) };
          } catch (e) {
            this.logger.warn(`Crawl skip ${norm}: ${(e as Error).message}`);
            return { norm, html: null as string | null };
          }
        }),
      );

      for (const { norm, html } of htmlResults) {
        if (!html) continue;

        let page = this.clean(norm, html);
        if (norm === seedNorm && this.isLiveWhaleCalendarHtml(html)) {
          const fromJson = await this.tryBuildPageFromLiveWhaleJson(seedParsed.origin, norm);
          if (fromJson) {
            this.logger.log(
              `LiveWhale JSON feed for ${seedParsed.hostname}: ${fromJson.cleanedText.length} chars, ${fromJson.detailLinks.length} detail link(s)`,
            );
            page = fromJson;
            queue.splice(0, queue.length);
          }
        }
        pages.push(page);

        for (const d of page.detailLinks) {
          if (detailPrefetchRemaining <= 0) break;
          if (!this.isLikelyEventDetailUrl(d, seedParsed)) continue;
          const dn = this.normalizeUrl(d);
          if (!dn || dn === norm) continue;
          if (!visited.has(dn) && !queued.has(dn)) {
            enqueue(dn);
            detailPrefetchRemaining--;
          }
        }

        for (const next of this.discoverCrawlTargets(norm, html, seedParsed)) {
          enqueue(next);
        }
      }

      if (this.crawlDelayMs > 0 && queue.length > 0 && pages.length < this.crawlMaxPages) {
        await new Promise((r) => setTimeout(r, this.crawlDelayMs));
      }
    }

    this.logger.log(`Crawl finished for ${seedParsed.hostname}: ${pages.length} page(s), queue_left=${queue.length}`);
    return pages.length > 0 ? pages : [await this.fetchAndClean(seedUrl)];
  }

  /** Current LiveWhale feeds return `{ meta, data: Event[] }`; older feeds were a bare array. */
  private liveWhaleEventRows(payload: unknown): Record<string, unknown>[] {
    const list = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
        ? (payload as { data: unknown[] }).data
        : [];
    return list.filter((row): row is Record<string, unknown> => this.isLiveWhaleEventRow(row));
  }

  private liveWhaleExtraPageUrls(payload: unknown, firstUrl: string): string[] {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
    const meta = (payload as { meta?: { total_pages?: unknown; page?: unknown } }).meta;
    const total = Number(meta?.total_pages);
    const current = Number(meta?.page) || 1;
    if (!Number.isFinite(total) || total <= current) return [];
    const urls: string[] = [];
    for (let page = current + 1; page <= Math.min(total, current + 2); page++) {
      const next = new URL(firstUrl);
      next.searchParams.set('page', String(page));
      urls.push(next.toString());
    }
    return urls;
  }

  private async fetchLiveWhaleEventRows(jsonUrl: string, referer: string): Promise<Record<string, unknown>[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);
    try {
      const res = await fetch(jsonUrl, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json,text/plain,*/*',
          Referer: referer,
        },
      });
      if (!res.ok) return [];
      const parsed = JSON.parse(await res.text()) as unknown;
      return this.liveWhaleEventRows(parsed);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  /** LiveWhale /live/json/events payloads are loosely typed; we only read known fields. */
  private isLiveWhaleEventRow(v: unknown): v is Record<string, unknown> {
    return v !== null && typeof v === 'object' && typeof (v as Record<string, unknown>).title === 'string';
  }

  private stripHtmlToText(html: string): string {
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private isLiveWhaleCalendarHtml(html: string): boolean {
    if (!/LiveWhale/i.test(html)) return false;
    if (/<meta[^>]+name\s*=\s*["']generator["'][^>]*content\s*=\s*["'][^"']*LiveWhale/i.test(html)) {
      return true;
    }
    if (/LiveWhale\s+Calendar/i.test(html)) return true;
    if (/\/live\/resource\/js\/[^"']*livewhale/i.test(html.toLowerCase())) return true;
    return false;
  }

  /** `uwgb.presence.io` → campus subdomain `uwgb`. */
  private isPresenceIoHost(hostname: string): boolean {
    return /(^|\.)presence\.io$/i.test(hostname);
  }

  private presenceSubdomain(hostname: string): string | null {
    const m = hostname.toLowerCase().match(/^([a-z0-9-]+)\.presence\.io$/i);
    return m?.[1] ?? null;
  }

  /**
   * Presence / Involve public campus events API:
   * `https://api.presence.io/{subdomain}/v1/events`
   */
  private async tryBuildPageFromPresenceJson(seedNorm: string): Promise<ScrapedPage | null> {
    let seed: URL;
    try {
      seed = new URL(seedNorm);
    } catch {
      return null;
    }
    const subdomain = this.presenceSubdomain(seed.hostname);
    if (!subdomain) return null;

    const jsonUrl = `https://api.presence.io/${encodeURIComponent(subdomain)}/v1/events`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(jsonUrl, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json,text/plain,*/*',
          Referer: seedNorm,
        },
      });
    } catch (e) {
      this.logger.warn(`Presence.io JSON ${jsonUrl}: ${(e as Error).message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      this.logger.warn(`Presence.io JSON ${jsonUrl}: HTTP ${res.status}`);
      return null;
    }

    let rows: unknown;
    try {
      rows = JSON.parse(await res.text()) as unknown;
    } catch {
      return null;
    }
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const cutoffMs = Date.now() - 36 * 60 * 60 * 1000; // keep recent + upcoming for GPT window filter
    const detailLinks: string[] = [];
    const candidateImages: string[] = [];
    const eventCandidates: EventCandidate[] = [];
    const lines: string[] = [
      '=== EVENTS FROM PRESENCE.IO JSON FEED ===',
      'Each block is one public campus listing. Prefer ISO start/end when present.',
    ];

    let kept = 0;
    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i];
      if (!raw || typeof raw !== 'object') continue;
      const ev = raw as Record<string, unknown>;
      const title = typeof ev.eventName === 'string' ? ev.eventName.trim() : '';
      if (!title) continue;
      const startUtc = typeof ev.startDateTimeUtc === 'string' ? ev.startDateTimeUtc.trim() : '';
      const endUtc = typeof ev.endDateTimeUtc === 'string' ? ev.endDateTimeUtc.trim() : '';
      const endMs = Date.parse(endUtc || startUtc);
      if (Number.isFinite(endMs) && endMs < cutoffMs) continue;

      const uri = typeof ev.uri === 'string' ? ev.uri.trim() : '';
      const detailUrl = uri ? `https://${subdomain}.presence.io/event/${uri}` : seedNorm;
      if (uri) detailLinks.push(detailUrl);

      const location = typeof ev.location === 'string' ? ev.location.trim() : '';
      const org = typeof ev.organizationName === 'string' ? ev.organizationName.trim() : '';
      const desc =
        typeof ev.description === 'string' ? this.stripHtmlToText(ev.description).slice(0, 1200) : '';
      const tags = Array.isArray(ev.tags)
        ? (ev.tags as unknown[]).filter((t): t is string => typeof t === 'string').join(', ')
        : '';

      kept += 1;
      lines.push('');
      lines.push(`--- Event ${kept} ---`);
      lines.push(`Title: ${title}`);
      if (startUtc) lines.push(`Start (ISO UTC): ${startUtc}`);
      if (endUtc) lines.push(`End (ISO UTC): ${endUtc}`);
      if (location) lines.push(`Location: ${location}`);
      if (org) lines.push(`Organizer: ${org}`);
      lines.push(`Detail URL: ${detailUrl}`);
      if (desc) lines.push(`Description: ${desc}`);
      if (tags) lines.push(`Tags: ${tags}`);

      const id = createHash('sha256')
        .update(`presence|${subdomain}|${uri || title}|${startUtc}`)
        .digest('hex')
        .slice(0, 12);
      eventCandidates.push({
        id,
        sourcePageUrl: seedNorm,
        title,
        rawBlockText: [
          title,
          startUtc ? `Start: ${startUtc}` : '',
          endUtc ? `End: ${endUtc}` : '',
          location ? `Location: ${location}` : '',
          org ? `Organizer: ${org}` : '',
          desc,
        ]
          .filter(Boolean)
          .join('\n')
          .slice(0, 2500),
        rawDateText: [startUtc, endUtc].filter(Boolean).join(' – ') || undefined,
        detailUrl,
        imageUrl: undefined,
      });
    }

    if (kept === 0) return null;
    const cleanedText = lines.join('\n');
    return {
      url: seedNorm,
      cleanedText,
      candidateImages: [...new Set(candidateImages)].slice(0, 40),
      detailLinks: [...new Set(detailLinks)].slice(0, 80),
      htmlLength: cleanedText.length,
      eventCandidates,
    };
  }

  /**
   * Fetch the standard LiveWhale upcoming-events JSON and turn it into listing text for GPT.
   * Same-origin path `/live/json/events` is used by many LiveWhale campus calendars.
   */
  private async tryBuildPageFromLiveWhaleJson(origin: string, seedNorm: string): Promise<ScrapedPage | null> {
    const jsonUrl = new URL('/live/json/events', origin).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(jsonUrl, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json,text/plain,*/*',
          Referer: seedNorm,
        },
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      this.logger.warn(`LiveWhale JSON ${jsonUrl}: HTTP ${res.status}`);
      return null;
    }
    const raw = await res.text();
    let data: unknown;
    try {
      data = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
    const rows = this.liveWhaleEventRows(data);
    if (rows.length === 0) return null;
    const extraPages = this.liveWhaleExtraPageUrls(data, jsonUrl);
    for (const pageUrl of extraPages) {
      const more = await this.fetchLiveWhaleEventRows(pageUrl, seedNorm);
      rows.push(...more);
    }
    if (!this.isLiveWhaleEventRow(rows[0])) return null;

    const detailLinks: string[] = [];
    const candidateImages: string[] = [];
    const lines: string[] = [
      '=== EVENTS FROM LIVEWHALE JSON FEED (same calendar site) ===',
      'Each block is one public listing. Use ISO dates when present.',
    ];

    for (let i = 0; i < rows.length; i++) {
      const ev = rows[i];
      const title = typeof ev.title === 'string' ? ev.title.trim() : '';
      if (!title) continue;
      const url = typeof ev.url === 'string' ? ev.url.trim() : '';
      if (url) detailLinks.push(url);
      const thumb = typeof ev.thumbnail === 'string' ? ev.thumbnail.trim() : '';
      if (thumb) candidateImages.push(thumb);

      const dateIso = typeof ev.date_iso === 'string' ? ev.date_iso.trim() : '';
      const dateUtc = typeof ev.date_utc === 'string' ? ev.date_utc.trim() : '';
      const date2Iso = typeof ev.date2_iso === 'string' ? ev.date2_iso.trim() : '';
      const dateLabel = typeof ev.date === 'string' ? ev.date.trim() : '';
      const timeLabel = typeof ev.date_time === 'string' ? ev.date_time.trim() : '';
      const loc = typeof ev.location === 'string' ? ev.location.trim() : '';
      const desc = typeof ev.description === 'string' ? this.stripHtmlToText(ev.description) : '';
      const contact = typeof ev.contact_info === 'string' ? this.stripHtmlToText(ev.contact_info) : '';
      const types = Array.isArray(ev.event_types)
        ? (ev.event_types as unknown[]).filter((t): t is string => typeof t === 'string').join(', ')
        : '';
      const tags = Array.isArray(ev.tags)
        ? (ev.tags as unknown[]).filter((t): t is string => typeof t === 'string').join(', ')
        : '';

      lines.push('');
      lines.push(`--- Event ${i + 1} ---`);
      lines.push(`Title: ${title}`);
      if (dateIso) lines.push(`Start (ISO): ${dateIso}`);
      if (date2Iso) lines.push(`End (ISO): ${date2Iso}`);
      if (dateUtc && !dateIso) lines.push(`Start (UTC field): ${dateUtc}`);
      if (dateLabel) lines.push(`Date (label): ${dateLabel}`);
      if (timeLabel) lines.push(`Time (label): ${timeLabel}`);
      if (loc) lines.push(`Location: ${loc}`);
      if (url) lines.push(`Detail URL: ${url}`);
      if (desc) lines.push(`Description: ${desc}`);
      if (contact) lines.push(`Contact: ${contact}`);
      if (types) lines.push(`Categories: ${types}`);
      if (tags) lines.push(`Tags: ${tags}`);
    }

    const cleanedText = lines.join('\n');
    if (cleanedText.length < 400) return null;

    return {
      url: seedNorm,
      cleanedText,
      candidateImages: [...new Set(candidateImages)].slice(0, 40),
      detailLinks: [...new Set(detailLinks)].slice(0, 40),
      htmlLength: cleanedText.length,
    };
  }

  private async fetchHtmlStatic(url: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} when fetching ${url}`);
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('html') && !contentType.includes('text')) {
        throw new Error(`Unsupported content-type "${contentType}" at ${url}`);
      }
      const ab = await res.arrayBuffer();
      if (ab.byteLength > MAX_HTML_BYTES) {
        this.logger.warn(`Truncating large page ${url} (${ab.byteLength} bytes)`);
      }
      const buf = Buffer.from(ab).subarray(0, MAX_HTML_BYTES);
      return buf.toString('utf-8');
    } finally {
      clearTimeout(timer);
    }
  }

  /** Static fetch first; optional Playwright pass when the response looks like a JS shell. */
  private async fetchHtml(url: string): Promise<string> {
    let html = await this.fetchHtmlStatic(url);
    if (this.playwright.shouldAttemptEnhancement(html)) {
      const rendered = await this.playwright.renderHtml(url);
      if (rendered) {
        const plain = rendered.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').trim();
        const plainWas = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').trim();
        if (rendered.length > html.length * 1.08 || plain.length > plainWas.length * 1.35) {
          this.logger.log(`Playwright enhanced ${url} (${plainWas.length} → ${plain.length} text chars)`);
          html = rendered;
        }
      }
    }
    return html;
  }

  /** Follow individual event pages discovered on listings (slug URLs, ?event=, etc.). */
  private isLikelyEventDetailUrl(abs: string, seed: URL): boolean {
    let u: URL;
    try {
      u = new URL(abs);
    } catch {
      return false;
    }
    if (u.hostname !== seed.hostname) return false;
    const path = u.pathname.toLowerCase();
    const q = u.search.toLowerCase();
    if (/\.(pdf|zip|docx?|xlsx?|pptx?|png|jpe?g|gif|webp|svg|css|js|mjs)(\?|$)/i.test(path)) {
      return false;
    }
    if (/[?&](event_id|eventid|eid|evt)=/i.test(q)) return true;
    if (/[?&]event=\d+/i.test(q)) return true;
    if (/(^|\/)(event|events)\/[^/]{4,}\/?$/i.test(path)) return true;
    if (/(^|\/)(event|events)\/[^/]+\/[^/]{3,}\/?$/i.test(path)) return true;
    if (/\/(workshop|seminar|symposium|lecture|colloquium)\/[^/]{4,}\/?$/i.test(path)) return true;
    return false;
  }

  /**
   * Strip noise, preserve helpful structural hints (headings, links, images, dates).
   */
  clean(baseUrl: string, html: string): ScrapedPage {
    let working = html.length > MAX_HTML_CHARS_CLEAN ? html.slice(0, MAX_HTML_CHARS_CLEAN) : html;
    const htmlLength = working.length;

    // 1. Drop wholesale: <script>, <style>, <noscript>, <svg>, comments
    let cleaned = working
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ');

    // 2. Try to find the main content section.
    cleaned = this.extractMainSection(cleaned);

    const eventCandidates = this.eventCandidates.extractFromHtml(baseUrl, cleaned);

    // 3. Collect images + detail links BEFORE we strip tags.
    const candidateImages = this.extractImageUrls(cleaned, baseUrl);
    const detailLinks = this.extractDetailLinks(cleaned, baseUrl);

    // 4. Convert structural tags to newlines / markers so GPT sees structure.
    let textish = cleaned
      .replace(/<\/(p|div|section|article|li|tr|h[1-6]|br|figure|figcaption)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<(h[1-6])[^>]*>/gi, '\n## ')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<a [^>]*href="([^"]+)"[^>]*>/gi, ' [$1] ')
      .replace(/<img [^>]*alt="([^"]+)"[^>]*>/gi, ' (image: $1) ')
      .replace(/<img [^>]*src="([^"]+)"[^>]*>/gi, ' (image-src: $1) ');

    // 5. Remove every remaining tag.
    textish = textish.replace(/<\/?[a-z][^>]*>/gi, ' ');

    // 6. Decode common HTML entities.
    textish = this.decodeEntities(textish);

    // 7. Collapse whitespace.
    textish = textish
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\s+|\s+$/g, '');

    return {
      url: baseUrl,
      cleanedText: textish,
      candidateImages,
      detailLinks,
      htmlLength,
      eventCandidates,
    };
  }

  private extractMainSection(html: string): string {
    const cap = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);
    // Prefer <main>, <article>, or any region with "event" in id/class.
    const candidates: RegExp[] = [
      /<main\b[\s\S]*?<\/main>/i,
      /<article\b[\s\S]*?<\/article>/i,
      /<section[^>]*(?:id|class)\s*=\s*["'][^"']*event[^"']*["'][\s\S]*?<\/section>/i,
      /<div[^>]*(?:id|class)\s*=\s*["'][^"']*event[^"']*["'][\s\S]*?<\/div>/i,
      /<div[^>]*(?:id|class)\s*=\s*["'][^"']*calendar[^"']*["'][\s\S]*?<\/div>/i,
    ];
    for (const re of candidates) {
      const m = html.match(re);
      if (m && m[0].length > 600) return cap(m[0], 600_000);
    }
    // Fall back to stripping obvious noise sections.
    return html
      .replace(/<header\b[\s\S]*?<\/header>/gi, ' ')
      .replace(/<footer\b[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<nav\b[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<aside\b[\s\S]*?<\/aside>/gi, ' ');
  }

  private extractImageUrls(html: string, baseUrl: string): string[] {
    const out = new Set<string>();
    const re = /<img\b[^>]*\bsrc=["']([^"']+)["']/gi;
    let m: RegExpExecArray | null;
    let iterations = 0;
    while ((m = re.exec(html))) {
      if (++iterations > 8000) break;
      const abs = this.toAbsolute(m[1], baseUrl);
      if (abs && this.looksLikeContentImage(abs)) out.add(abs);
      if (out.size >= 40) break;
    }
    return Array.from(out);
  }

  private extractDetailLinks(html: string, baseUrl: string): string[] {
    const out = new Set<string>();
    const re = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    let iterations = 0;
    while ((m = re.exec(html))) {
      if (++iterations > MAX_ANCHOR_SCAN_ITERATIONS) break;
      const href = m[1];
      if (!href || href.startsWith('#') || href.toLowerCase().startsWith('javascript:')) continue;
      const txt = m[2].replace(/<[^>]+>/g, '').toLowerCase();
      const linkLower = href.toLowerCase();
      const looksRelevant =
        linkLower.includes('event') ||
        linkLower.includes('calendar') ||
        linkLower.includes('happening') ||
        txt.includes('event') ||
        txt.includes('register') ||
        txt.includes('read more') ||
        txt.includes('details');
      if (!looksRelevant) continue;
      const abs = this.toAbsolute(href, baseUrl);
      if (abs) out.add(abs);
      if (out.size >= 40) break;
    }
    return Array.from(out);
  }

  private toAbsolute(href: string, baseUrl: string): string | null {
    try {
      return new URL(href, baseUrl).toString();
    } catch {
      return null;
    }
  }

  private looksLikeContentImage(src: string): boolean {
    const lower = src.toLowerCase();
    if (lower.endsWith('.svg')) return false;
    if (lower.includes('icon') || lower.includes('logo') || lower.includes('avatar')) return false;
    if (lower.includes('sprite') || lower.includes('placeholder')) return false;
    return /\.(jpe?g|png|webp|gif)(\?|$)/i.test(lower) || lower.includes('cdn') || lower.includes('uploads');
  }

  private decodeEntities(s: string): string {
    return s
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
  }

  /** Stable URL for de-duplication (no hash, sorted query, trimmed trailing slash on path). */
  private normalizeUrl(href: string): string | null {
    try {
      const u = new URL(href);
      u.hash = '';
      const sp = new URLSearchParams(u.search);
      const keys = [...new Set([...sp.keys()])].sort();
      const out = new URL(`${u.origin}${u.pathname}`);
      for (const k of keys) {
        for (const v of sp.getAll(k)) {
          out.searchParams.append(k, v);
        }
      }
      if (out.pathname.length > 1 && out.pathname.endsWith('/')) {
        out.pathname = out.pathname.slice(0, -1);
      }
      return out.toString();
    } catch {
      return null;
    }
  }

  /**
   * Pagination and category nav are almost always in the first/last parts of the document.
   * Scanning a trimmed slice avoids pathological RAM/CPU on very large HTML files.
   */
  private htmlSliceForLinkScan(html: string): string {
    if (html.length <= MAX_HTML_CHARS_LINK_SCAN) return html;
    const head = Math.floor(MAX_HTML_CHARS_LINK_SCAN * 0.72);
    const tail = MAX_HTML_CHARS_LINK_SCAN - head;
    return html.slice(0, head) + html.slice(-tail);
  }

  /**
   * Extract same-origin URLs worth following for event listings: pagination,
   * category hubs, calendar views, archives, and `<link rel="next">`.
   */
  private discoverCrawlTargets(currentUrl: string, html: string, seed: URL): string[] {
    const scan = this.htmlSliceForLinkScan(html);
    const out = new Set<string>();
    const current = new URL(currentUrl);

    const relNext =
      scan.match(/<link[^>]*\brel\s*=\s*["'][^"']*next[^"']*["'][^>]*\bhref\s*=\s*["']([^"']+)["']/i) ||
      scan.match(/<link[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*\brel\s*=\s*["'][^"']*next[^"']*["']/i);
    if (relNext?.[1]) {
      const abs = this.toAbsolute(relNext[1], currentUrl);
      if (abs && this.crawlLinkScore(seed, current, new URL(abs)) >= 8) out.add(abs);
    }

    const re = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    let iterations = 0;
    while ((m = re.exec(scan))) {
      if (++iterations > MAX_ANCHOR_SCAN_ITERATIONS) break;
      const href = m[1]?.trim();
      if (!href || href.startsWith('#') || href.toLowerCase().startsWith('javascript:')) continue;
      const abs = this.toAbsolute(href, currentUrl);
      if (!abs) continue;
      let linkUrl: URL;
      try {
        linkUrl = new URL(abs);
      } catch {
        continue;
      }
      if (linkUrl.hostname !== seed.hostname) continue;

      const inner = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      let navBoost = /\b(next|older|more|›|»|→|previous|prev)\b/i.test(inner) ? 28 : 0;
      if (/\b(load\s*more|show\s*more|view\s*more)\b/i.test(inner)) navBoost += 32;

      const score = this.crawlLinkScore(seed, current, linkUrl) + navBoost;
      if (score >= 10) out.add(abs);
      if (out.size >= 400) break;
    }

    return [...out];
  }

  private crawlLinkScore(seed: URL, current: URL, link: URL): number {
    const path = link.pathname.toLowerCase();
    const search = link.search.toLowerCase();
    const full = `${path} ${search}`;

    if (/\.(pdf|zip|rar|7z|docx?|xlsx?|pptx?|png|jpe?g|gif|svg|webp|ico|css|js|mjs|map|woff2?|ttf|eot|mp4|webm|mp3)(\?|$)/i.test(link.pathname)) {
      return -999;
    }
    if (/mailto:|tel:/i.test(link.href)) return -999;
    if (/(^|\/)(login|logout|signin|sign-in|signup|sign-up|register|account|password|reset|subscribe|unsubscribe|checkout|cart)(\/|$|\?)/i.test(full)) {
      return -80;
    }
    if (/privacy|terms|cookie|accessibility|sitemap|facebook\.com|twitter\.com|t\.co|instagram\.com|linkedin\.com|youtube\.com/i.test(full)) {
      return -80;
    }

    let s = 0;

    // Pagination / listing offsets (works for ?page=2, ?paged=2, Drupal offset, etc.)
    if (/[?&](page|paged|pg|pn|pag|page_no|page_number|offset|start|from|cursor|skip|per_page|limit)=/i.test(search)) {
      s += 45;
    }
    if (/[?&]page=\d+/i.test(search)) s += 15;

    // Path-based paging: /events/page/2/, /listing/pg/3
    if (/(^|\/)(page|pg|pages)\/\d{1,4}(\/|$|\?)/i.test(path)) s += 44;

    // Calendar / archive shapes
    if (/\/\d{4}(-|\/)\d{2}(-|\/)\d{0,2}\b/.test(path)) s += 22;
    if (/[?&](month|year|m|mo|cal|view|mode|w|week|day)=/i.test(search)) s += 22;
    if (/ical|\.ics(\?|$)/i.test(full)) s -= 50;

    // Obvious event-listing paths
    if (/events?|calendar|agenda|schedule|listing|programs?|what'?s-?on|upcoming|today|seminar|symposium|colloquium|workshop/i.test(full)) {
      s += 32;
    }
    if (/category|categories|topics?|types?|tags?\/|\/tag\//i.test(full)) s += 22;

    // Same path as current page but different filters (faceted nav)
    if (link.pathname === current.pathname && search.length > 1 && search !== current.search.toLowerCase()) {
      s += 16;
    }

    // Stay near the seed path prefix when the seed is not site root
    const seedPath = seed.pathname.replace(/\/+$/, '') || '/';
    if (seedPath !== '/' && seedPath !== '') {
      if (path === seedPath || path.startsWith(`${seedPath}/`)) s += 18;
    }

    // Site-root seeds: still prefer obvious listing sections
    if ((seedPath === '/' || seedPath === '') && /events?|calendar|agenda|schedule/i.test(full)) {
      s += 24;
    }

    s += this.nonEventPathPenalty(path, search);

    return s;
  }

  /**
   * Down-rank admissions, blogs, news, etc. unless the URL still looks like an event/calendar hub.
   */
  private nonEventPathPenalty(path: string, search: string): number {
    const full = `${path} ${search}`;
    if (/events?|calendar|agenda|schedule|symposium|seminar|workshop|colloquium|happening|register|rsvp/i.test(full)) {
      return 0;
    }
    if (/(^|\/)(admissions?|financial-aid|tuition|apply|application)(?:\/|$)/i.test(path)) return -140;
    if (
      /(^|\/)(blogs?|faculty|staff\/|people\/|directory|careers|jobs|giving|donate|alumni|magazine|press-office|press\/)(?:\/|$)/i.test(
        path,
      )
    ) {
      return -140;
    }
    if (/\/news(\/|$)/i.test(path)) return -110;
    if (/(^|\/)(policy|policies|legal|veterans|disability-services)(?:\/|$)/i.test(path)) return -120;
    return 0;
  }
}
