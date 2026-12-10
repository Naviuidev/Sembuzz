import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateSchoolAdminPostDto } from './dto/create-post.dto';
import {
  EVENT_STATUS,
  parsePublishAt,
  resolveSchoolAdminCreateStatus,
} from '../../events/event-publishing.constants';
import {
  assertNoPendingEditForOriginal,
  isLivePostEditTarget,
} from '../../events/event-edit-revision.util';
import { invalidateSchoolScopedServerCaches } from '../../master-admin/schools/school-overview-cache.registry';
import { PushNotificationService } from '../../push/push-notification.service';
import {
  normalizeEventLocation,
  parseEventDateYmd,
  parseEventTimeHm,
  serializeActionButtons,
} from '../../events/event-post-fields.util';

@Injectable()
export class SchoolAdminPostsService {
  constructor(
    private prisma: PrismaService,
    private pushNotifications: PushNotificationService,
  ) {}

  async create(schoolAdminId: string, schoolId: string, dto: CreateSchoolAdminPostDto) {
    await this.validateCategorySubCategory(schoolId, dto.categoryId, dto.subCategoryId);
    const publishAt = parsePublishAt(dto.publishAt);
    if (dto.publishAt && !publishAt) {
      throw new BadRequestException('publishAt must be a valid ISO 8601 datetime.');
    }
    const now = new Date();
    const { status, publishedAt } = resolveSchoolAdminCreateStatus(publishAt, now);
    const imageUrlsJson = dto.imageUrls?.length ? JSON.stringify(dto.imageUrls) : null;
    const eventDate = parseEventDateYmd(dto.eventDate);
    const eventStartTime = parseEventTimeHm(dto.eventStartTime);
    const eventEndTime = parseEventTimeHm(dto.eventEndTime);
    const eventLocation = normalizeEventLocation(dto.eventLocation);
    const actionButtons = serializeActionButtons(dto.actionButtons);

    try {
      const created = await this.prisma.event.create({
        data: {
          schoolAdminId,
          subCategoryId: dto.subCategoryId,
          categoryId: dto.categoryId,
          schoolId,
          title: dto.title.trim(),
          description: dto.description ?? null,
          externalLink: dto.externalLink ?? null,
          eventDate,
          eventStartTime,
          eventEndTime,
          eventLocation,
          actionButtons,
          commentsEnabled: dto.commentsEnabled ?? false,
          imageUrls: imageUrlsJson,
          status,
          publishAt,
          publishedAt,
        },
        include: {
          subCategory: {
            select: {
              id: true,
              name: true,
              category: { select: { id: true, name: true } },
            },
          },
          schoolAdmin: { select: { id: true, name: true, email: true } },
        },
      });

      if (status === EVENT_STATUS.PUBLISHED) {
        void this.pushNotifications
          .notifyUsersForApprovedEvent({
            id: created.id,
            schoolId: created.schoolId,
            subCategoryId: created.subCategoryId,
            title: created.title,
          })
          .catch(() => undefined);
      }

      invalidateSchoolScopedServerCaches(schoolId);
      return created;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
        throw new BadRequestException('Invalid category or subcategory for this school.');
      }
      throw e;
    }
  }

  async findAllForSchool(schoolId: string) {
    return this.prisma.event.findMany({
      where: { schoolId },
      include: {
        subCategory: {
          select: {
            id: true,
            name: true,
            category: { select: { id: true, name: true } },
          },
        },
        subCategoryAdmin: {
          select: { id: true, name: true, email: true },
        },
        schoolAdmin: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, schoolId: string) {
    const event = await this.prisma.event.findFirst({
      where: { id, schoolId },
      include: {
        subCategory: {
          select: {
            id: true,
            name: true,
            category: { select: { id: true, name: true } },
          },
        },
        subCategoryAdmin: {
          select: { id: true, name: true, email: true },
        },
        schoolAdmin: {
          select: { id: true, name: true, email: true },
        },
      },
    });
    if (!event) {
      throw new NotFoundException('Post not found');
    }
    return event;
  }

  async cancelScheduled(id: string, schoolId: string) {
    const event = await this.prisma.event.findFirst({ where: { id, schoolId } });
    if (!event) throw new NotFoundException('Post not found');
    if (event.status !== EVENT_STATUS.SCHEDULED) {
      throw new BadRequestException('Only scheduled posts can be cancelled.');
    }
    return this.prisma.event.update({
      where: { id },
      data: { status: EVENT_STATUS.CANCELLED },
    });
  }

  async delete(id: string, schoolId: string) {
    const event = await this.prisma.event.findFirst({
      where: { id, schoolId },
    });
    if (!event) {
      throw new NotFoundException('Post not found');
    }
    await this.prisma.event.delete({ where: { id } });
    invalidateSchoolScopedServerCaches(schoolId);
    return { deleted: true };
  }

  async submitEditRevision(
    id: string,
    schoolId: string,
    schoolAdminId: string,
    data: {
      title?: string;
      description?: string;
      externalLink?: string;
      eventDate?: string;
      eventStartTime?: string;
      eventEndTime?: string;
      eventLocation?: string;
      actionButtons?: { label: string; url: string }[];
      commentsEnabled?: boolean;
      imageUrls?: string[];
    },
  ) {
    const event = await this.prisma.event.findFirst({
      where: { id, schoolId, schoolAdminId },
    });
    if (!event) {
      throw new NotFoundException('Post not found');
    }
    if (!isLivePostEditTarget(event.status)) {
      throw new BadRequestException('Only live or scheduled school posts can be edited through approval.');
    }
    await assertNoPendingEditForOriginal(this.prisma, event.id);

    const title = (data.title ?? event.title).trim();
    if (!title) {
      throw new BadRequestException('Title is required.');
    }

    const imageUrlsJson =
      data.imageUrls !== undefined
        ? (() => {
            const arr = data.imageUrls.filter((u) => typeof u === 'string' && u.trim());
            return arr.length > 0 ? JSON.stringify(arr) : null;
          })()
        : event.imageUrls;

    const eventDate =
      data.eventDate !== undefined
        ? data.eventDate
          ? parseEventDateYmd(data.eventDate)
          : null
        : event.eventDate;
    const eventStartTime =
      data.eventStartTime !== undefined
        ? data.eventStartTime
          ? parseEventTimeHm(data.eventStartTime)
          : null
        : event.eventStartTime;
    const eventEndTime =
      data.eventEndTime !== undefined
        ? data.eventEndTime
          ? parseEventTimeHm(data.eventEndTime)
          : null
        : event.eventEndTime;
    const eventLocation =
      data.eventLocation !== undefined
        ? normalizeEventLocation(data.eventLocation)
        : event.eventLocation;
    const actionButtons =
      data.actionButtons !== undefined
        ? serializeActionButtons(data.actionButtons)
        : event.actionButtons;

    return this.prisma.event.create({
      data: {
        schoolAdminId,
        subCategoryId: event.subCategoryId,
        categoryId: event.categoryId,
        schoolId: event.schoolId,
        title,
        description: data.description !== undefined ? data.description ?? null : event.description,
        externalLink:
          data.externalLink !== undefined ? data.externalLink || null : event.externalLink,
        eventDate,
        eventStartTime,
        eventEndTime,
        eventLocation,
        actionButtons,
        commentsEnabled: data.commentsEnabled ?? event.commentsEnabled,
        imageUrls: imageUrlsJson,
        status: EVENT_STATUS.PENDING,
        publishAt: event.publishAt,
        resubmitFromEventId: event.id,
      },
      include: {
        subCategory: {
          select: {
            id: true,
            name: true,
            category: { select: { id: true, name: true } },
          },
        },
        schoolAdmin: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async update(
    id: string,
    schoolId: string,
    data: {
      title?: string;
      description?: string;
      externalLink?: string;
      eventDate?: string;
      eventStartTime?: string;
      eventEndTime?: string;
      eventLocation?: string;
      actionButtons?: { label: string; url: string }[];
      commentsEnabled?: boolean;
      imageUrls?: string[];
      publishAt?: string;
    },
  ) {
    const event = await this.prisma.event.findFirst({
      where: { id, schoolId },
    });
    if (!event) {
      throw new NotFoundException('Post not found');
    }
    if (event.status === EVENT_STATUS.PUBLISHED) {
      throw new BadRequestException('Published posts cannot be rescheduled from here.');
    }
    if (event.status !== EVENT_STATUS.SCHEDULED && event.schoolAdminId) {
      throw new BadRequestException('Only scheduled school-admin posts can be edited.');
    }

    const updateData: {
      title?: string;
      description?: string;
      externalLink?: string | null;
      eventDate?: Date | null;
      eventStartTime?: string | null;
      eventEndTime?: string | null;
      eventLocation?: string | null;
      actionButtons?: string | null;
      commentsEnabled?: boolean;
      imageUrls?: string | null;
      publishAt?: Date;
    } = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.externalLink !== undefined) updateData.externalLink = data.externalLink || null;
    if (data.eventDate !== undefined) {
      updateData.eventDate = data.eventDate ? parseEventDateYmd(data.eventDate) : null;
    }
    if (data.eventStartTime !== undefined) {
      updateData.eventStartTime = data.eventStartTime ? parseEventTimeHm(data.eventStartTime) : null;
    }
    if (data.eventEndTime !== undefined) {
      updateData.eventEndTime = data.eventEndTime ? parseEventTimeHm(data.eventEndTime) : null;
    }
    if (data.eventLocation !== undefined) {
      updateData.eventLocation = normalizeEventLocation(data.eventLocation);
    }
    if (data.actionButtons !== undefined) {
      updateData.actionButtons = serializeActionButtons(data.actionButtons);
    }
    if (data.commentsEnabled !== undefined) updateData.commentsEnabled = data.commentsEnabled;
    if (data.imageUrls !== undefined) {
      const arr = Array.isArray(data.imageUrls) ? data.imageUrls.filter((u) => typeof u === 'string' && u.trim()) : [];
      updateData.imageUrls = arr.length > 0 ? JSON.stringify(arr) : null;
    }
    if (data.publishAt !== undefined) {
      const publishAt = parsePublishAt(data.publishAt);
      if (!publishAt) throw new BadRequestException('publishAt must be a valid ISO 8601 datetime.');
      updateData.publishAt = publishAt;
    }

    const updated = await this.prisma.event.update({
      where: { id },
      data: updateData,
      include: {
        subCategory: {
          select: {
            id: true,
            name: true,
            category: { select: { id: true, name: true } },
          },
        },
        subCategoryAdmin: {
          select: { id: true, name: true, email: true },
        },
        schoolAdmin: {
          select: { id: true, name: true, email: true },
        },
      },
    });
    invalidateSchoolScopedServerCaches(schoolId);
    return updated;
  }

  private async validateCategorySubCategory(schoolId: string, categoryId: string, subCategoryId: string) {
    const cat = await this.prisma.category.findFirst({
      where: { id: categoryId, schoolId },
      include: { subcategories: { where: { id: subCategoryId }, select: { id: true } } },
    });
    if (!cat) throw new BadRequestException('Category not found');
    if (!cat.subcategories.length) {
      throw new BadRequestException('Subcategory not found or does not belong to category');
    }
  }
}
