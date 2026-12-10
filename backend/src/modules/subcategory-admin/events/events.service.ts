import { Injectable, ForbiddenException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import OpenAI from 'openai';
import { CreateEventDto } from './dto/create-event.dto';
import {
  EVENT_STATUS,
  EVENT_APPROVED_LIST_STATUSES,
  parsePublishAt,
} from '../../events/event-publishing.constants';
import {
  parseEventDateYmd,
  parseEventTimeHm,
  normalizeEventLocation,
  serializeActionButtons,
} from '../../events/event-post-fields.util';
import {
  assertNoPendingEditForOriginal,
  isLivePostEditTarget,
} from '../../events/event-edit-revision.util';
import { invalidateSchoolScopedServerCaches } from '../../master-admin/schools/school-overview-cache.registry';

export interface AnalyzeBannerResult {
  title: string;
  description: string;
  externalLink: string;
}

@Injectable()
export class EventsService {
  private openai: OpenAI | null = null;

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
  ) {
    const apiKey = this.config.get<string>('OPENAI_API_KEY');
    if (apiKey) {
      this.openai = new OpenAI({ apiKey });
    }
  }

  async create(subCategoryAdminId: string, dto: CreateEventDto) {
    const admin = await this.prisma.subCategoryAdmin.findUnique({
      where: { id: subCategoryAdminId },
      select: { categoryId: true, schoolId: true },
    });
    if (!admin) {
      throw new ForbiddenException('Subcategory admin not found');
    }

    let lockedSubCategoryId = dto.subCategoryId;
    if (dto.resubmitFromEventId) {
      const original = await this.prisma.event.findFirst({
        where: {
          id: dto.resubmitFromEventId,
          subCategoryAdminId,
        },
      });
      if (!original) {
        throw new BadRequestException(
          'Original post not found or you do not have permission to revise it.',
        );
      }
      const isReverted = original.status === EVENT_STATUS.REVERTED;
      const isLiveEdit = isLivePostEditTarget(original.status);
      if (!isReverted && !isLiveEdit) {
        throw new BadRequestException(
          'Only correction requests or live approved posts can be resubmitted from this link.',
        );
      }
      if (isLiveEdit) {
        await assertNoPendingEditForOriginal(this.prisma, original.id);
        lockedSubCategoryId = original.subCategoryId;
      }
    }

    const imageUrlsJson = dto.imageUrls?.length
      ? JSON.stringify(dto.imageUrls)
      : null;
    const publishAt = parsePublishAt(dto.publishAt);
    if (dto.publishAt && !publishAt) {
      throw new BadRequestException('publishAt must be a valid ISO 8601 datetime.');
    }
    const eventDate = parseEventDateYmd(dto.eventDate);
    const eventStartTime = parseEventTimeHm(dto.eventStartTime);
    const eventEndTime = parseEventTimeHm(dto.eventEndTime);
    const eventLocation = normalizeEventLocation(dto.eventLocation);
    const actionButtons = serializeActionButtons(dto.actionButtons);
    try {
      const created = await this.prisma.event.create({
        data: {
          subCategoryAdminId,
          subCategoryId: lockedSubCategoryId,
          categoryId: admin.categoryId,
          schoolId: admin.schoolId,
          title: dto.title.trim(),
          description: dto.description ?? null,
          externalLink: dto.externalLink ?? null,
          eventDate,
          eventStartTime,
          eventEndTime,
          eventLocation,
          actionButtons,
          commentsEnabled: dto.commentsEnabled ?? true,
          imageUrls: imageUrlsJson,
          status: EVENT_STATUS.PENDING,
          publishAt,
          resubmitFromEventId: dto.resubmitFromEventId ?? null,
        },
        include: {
          subCategory: { select: { id: true, name: true } },
        },
      });
      invalidateSchoolScopedServerCaches(admin.schoolId);
      return created;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2003') {
          throw new BadRequestException(
            'Invalid subcategory. Pick a subcategory you manage and try again.',
          );
        }
        if (e.code === 'P2002') {
          throw new BadRequestException('Duplicate event. Try again.');
        }
      }
      throw e;
    }
  }

  async countDashboardPosts(subCategoryAdminId: string) {
    const [pending, reverted, published] = await Promise.all([
      this.prisma.event.count({
        where: {
          subCategoryAdminId,
          status: { in: [EVENT_STATUS.PENDING, EVENT_STATUS.SCHEDULE_MISSED] },
        },
      }),
      this.prisma.event.count({
        where: { subCategoryAdminId, status: EVENT_STATUS.REVERTED },
      }),
      this.prisma.event.count({
        where: {
          subCategoryAdminId,
          status: { in: [...EVENT_APPROVED_LIST_STATUSES] },
        },
      }),
    ]);
    return { pending, reverted, published };
  }

  async findPendingBySubCategoryAdmin(subCategoryAdminId: string) {
    return this.prisma.event.findMany({
      where: {
        subCategoryAdminId,
        status: { in: [EVENT_STATUS.PENDING, EVENT_STATUS.SCHEDULE_MISSED] },
      },
      include: {
        subCategory: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findRevertedBySubCategoryAdmin(subCategoryAdminId: string) {
    const reverted = await this.prisma.event.findMany({
      where: {
        subCategoryAdminId,
        status: 'reverted',
      },
      include: {
        subCategory: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (reverted.length === 0) {
      return reverted;
    }

    const approved = await this.prisma.event.findMany({
      where: { subCategoryAdminId, status: { in: [...EVENT_APPROVED_LIST_STATUSES] } },
      select: { title: true, subCategoryId: true },
    });

    const approvedKeys = new Set(
      approved.map((e) => `${e.subCategoryId}:${e.title.trim().toLowerCase()}`),
    );

    return reverted.filter(
      (e) => !approvedKeys.has(`${e.subCategoryId}:${e.title.trim().toLowerCase()}`),
    );
  }

  async findApprovedBySubCategoryAdmin(subCategoryAdminId: string) {
    return this.prisma.event.findMany({
      where: {
        subCategoryAdminId,
        status: { in: [...EVENT_APPROVED_LIST_STATUSES] },
      },
      include: {
        subCategory: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async analyzeBannerImage(imageBuffer: Buffer, mimeType: string): Promise<AnalyzeBannerResult> {
    if (!this.openai) {
      throw new Error('OpenAI API key is not configured. Set OPENAI_API_KEY in .env');
    }

    const base64 = imageBuffer.toString('base64');
    const mediaType = mimeType || 'image/jpeg';

    const response = await this.openai.chat.completions.create({
      model: 'gpt-4o',
      max_tokens: 500,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Analyze this banner/event image and extract or suggest:
1. title - A short, clear title for the event or content (one line).
2. description - A brief description (2-4 sentences). If no text is visible, describe what the image shows and suggest a generic description.
3. externalLink - If any URL or link is visible in the image, extract it. Otherwise return empty string "".

Respond ONLY with valid JSON in this exact format, no other text:
{"title":"...","description":"...","externalLink":"..."}`,
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mediaType};base64,${base64}`,
              },
            },
          ],
        },
      ],
    });

    const content = response.choices[0]?.message?.content?.trim();
    if (!content) {
      return { title: '', description: '', externalLink: '' };
    }

    try {
      const parsed = JSON.parse(content) as AnalyzeBannerResult;
      return {
        title: typeof parsed.title === 'string' ? parsed.title : '',
        description: typeof parsed.description === 'string' ? parsed.description : '',
        externalLink: typeof parsed.externalLink === 'string' ? parsed.externalLink : '',
      };
    } catch {
      return { title: '', description: '', externalLink: '' };
    }
  }
}
