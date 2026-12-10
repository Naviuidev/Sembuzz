import { createHash } from 'crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { BoundedTtlCache } from '../../../common/cache/bounded-ttl-cache';
import { countAdsForSchool } from '../../../common/dashboard/active-ad-count.util';
import { registerAdminDashboardCacheInvalidator } from '../../../common/dashboard/admin-dashboard-cache.registry';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  EVENT_PUBLIC_STATUSES,
  EVENT_SCHEDULED_STATUSES,
  EVENT_STATUS,
} from '../../events/event-publishing.constants';
import { MASTER_ADMIN_POST_STATUSES } from '../posts/posts.constants';
import type { MasterAdminJwtPayload } from '../types/master-admin-jwt.types';

const CACHE_TTL_MS = Number(process.env.ADMIN_DASHBOARD_CACHE_MS ?? 30_000);
const CACHE_MAX = Number(process.env.ADMIN_DASHBOARD_CACHE_MAX ?? 48);

@Injectable()
export class MasterAdminDashboardService implements OnModuleInit {
  private readonly summaryCache = new BoundedTtlCache<Record<string, unknown>>(CACHE_MAX, CACHE_TTL_MS);

  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    registerAdminDashboardCacheInvalidator((hint) => this.invalidateCache(hint));
  }

  private cacheKey(actor?: MasterAdminJwtPayload): string {
    if (actor?.role === 'school_master_admin') {
      const scope = JSON.stringify({
        sub: actor.sub,
        schoolId: actor.schoolId,
        allowedSubCategoryIds: [...(actor.allowedSubCategoryIds ?? [])].sort(),
      });
      const hash = createHash('sha256').update(scope).digest('hex').slice(0, 12);
      return `ma:sma:${hash}`;
    }
    return 'ma:platform';
  }

  invalidateCache(hint: { schoolId?: string }): void {
    if (hint.schoolId?.trim()) {
      // Platform totals and scoped SMA hashes both change on school writes.
      this.summaryCache.clear();
    }
  }

  private schoolWhere(actor?: MasterAdminJwtPayload): Prisma.SchoolWhereInput | undefined {
    if (actor?.role === 'school_master_admin' && actor.schoolId) {
      return { id: actor.schoolId };
    }
    return undefined;
  }

  private scopedSchoolFilter(actor?: MasterAdminJwtPayload): { schoolId?: string } | undefined {
    if (actor?.role === 'school_master_admin' && actor.schoolId) {
      return { schoolId: actor.schoolId };
    }
    return undefined;
  }

  private eventWhere(actor?: MasterAdminJwtPayload): Prisma.EventWhereInput {
    const filter = this.scopedSchoolFilter(actor);
    const where: Prisma.EventWhereInput = { ...filter };
    if (actor?.role === 'school_master_admin' && (actor.allowedSubCategoryIds?.length ?? 0) > 0) {
      where.subCategoryId = { in: actor.allowedSubCategoryIds };
    }
    return where;
  }

  /** MasterAdminGuard required; cache key separates platform vs school-scoped MA roles. */
  async getSummary(actor?: MasterAdminJwtPayload) {
    const key = `summary:${this.cacheKey(actor)}`;
    const cached = this.summaryCache.get(key);
    if (cached) return cached as Awaited<ReturnType<MasterAdminDashboardService['buildSummary']>>;
    const built = await this.buildSummary(actor);
    this.summaryCache.set(key, built);
    return built;
  }

  async getRecentSchools(actor?: MasterAdminJwtPayload) {
    const schoolWhere = this.schoolWhere(actor);
    if (schoolWhere?.id) {
      return this.prisma.school.findMany({
        where: schoolWhere,
        select: this.recentSchoolSelect,
      });
    }
    return this.prisma.school.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 8,
      select: this.recentSchoolSelect,
    });
  }

  private readonly recentSchoolSelect = {
    id: true,
    refNum: true,
    name: true,
    image: true,
    city: true,
    state: true,
    isActive: true,
  } as const;

  private async buildSummary(actor?: MasterAdminJwtPayload) {
    const schoolWhere = this.schoolWhere(actor);
    const schoolFilter = this.scopedSchoolFilter(actor);
    const eventWhere = this.eventWhere(actor);
    const postStatuses = { in: [...MASTER_ADMIN_POST_STATUSES] };
    const now = new Date();

    const adsSchoolId =
      actor?.role === 'school_master_admin' && actor.schoolId ? actor.schoolId : undefined;

    const [
      schoolTotal,
      schoolActive,
      users,
      postsTotal,
      postsPending,
      postsPublished,
      postsScheduled,
      postsDraft,
      blogsTotal,
      blogSavedDrafts,
      upcoming,
      pipelinePending,
      postRequestsPending,
      messagingPending,
      ads,
    ] = await Promise.all([
      schoolWhere
        ? this.prisma.school.count({ where: schoolWhere })
        : this.prisma.school.count(),
      schoolWhere
        ? this.prisma.school.count({ where: { ...schoolWhere, isActive: true } })
        : this.prisma.school.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: schoolFilter }),
      this.prisma.event.count({ where: { ...eventWhere, status: postStatuses } }),
      this.prisma.event.count({ where: { ...eventWhere, status: 'pending' } }),
      this.prisma.event.count({
        where: { ...eventWhere, status: { in: [...EVENT_PUBLIC_STATUSES] } },
      }),
      this.prisma.event.count({
        where: { ...eventWhere, status: { in: [...EVENT_SCHEDULED_STATUSES] } },
      }),
      this.prisma.event.count({ where: { ...eventWhere, status: EVENT_STATUS.DRAFT } }),
      this.prisma.blogPost.count({ where: schoolFilter }),
      this.prisma.blogPost.count({
        where: { ...schoolFilter, published: false, status: { not: 'rejected' } },
      }),
      this.prisma.upcomingPost.count({ where: schoolFilter }),
      this.prisma.externalCategorySchoolPipelineRequest.count({
        where: { ...schoolFilter, status: 'pending' },
      }),
      this.prisma.externalSchoolPostRequest.count({
        where: { ...schoolFilter, status: 'pending' },
      }),
      this.countMessagingPending(schoolFilter?.schoolId),
      adsSchoolId
        ? countAdsForSchool(this.prisma, adsSchoolId, now)
        : this.countPlatformAds(now),
    ]);

    return {
      schools: {
        total: schoolTotal,
        active: schoolActive,
        inactive: schoolTotal - schoolActive,
      },
      users,
      posts: {
        total: postsTotal,
        pending: postsPending,
        published: postsPublished,
        scheduled: postsScheduled,
        draft: postsDraft,
      },
      blogs: {
        total: blogsTotal,
        savedDrafts: blogSavedDrafts,
      },
      upcoming,
      external: {
        pipelinePending,
        postRequestsPending,
        pendingTotal: pipelinePending + postRequestsPending,
      },
      ads,
      messaging: { pendingTotal: messagingPending },
    };
  }

  private async countMessagingPending(schoolId?: string): Promise<number> {
    const schoolFilter = schoolId ? { schoolId } : {};
    const [club, student, clubDel, studentDel] = await Promise.all([
      this.prisma.clubGroupChatRequest.count({ where: { ...schoolFilter, status: 'pending' } }),
      this.prisma.studentChatGroupRequest.count({ where: { ...schoolFilter, status: 'pending' } }),
      this.prisma.clubGroupChatDeleteRequest.count({ where: { ...schoolFilter, status: 'pending' } }),
      this.prisma.studentChatGroupDeleteRequest.count({ where: { ...schoolFilter, status: 'pending' } }),
    ]);
    return club + student + clubDel + studentDel;
  }

  private async countPlatformAds(now: Date) {
    const active = { startAt: { lte: now }, endAt: { gte: now } };
    const [bannerTotal, sponsoredTotal, bannerActive, sponsoredActive] = await Promise.all([
      this.prisma.bannerAd.count(),
      this.prisma.sponsoredAd.count(),
      this.prisma.bannerAd.count({ where: active }),
      this.prisma.sponsoredAd.count({ where: active }),
    ]);
    return { bannerTotal, sponsoredTotal, bannerActive, sponsoredActive };
  }
}