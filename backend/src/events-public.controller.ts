import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { PublishedBlogsService } from './published-blogs.service';
import {
  EVENT_PUBLIC_STATUSES,
  EVENT_SCHEDULED_STATUSES,
} from './modules/events/event-publishing.constants';
import { FILTERS_FEATURE_CODE } from './modules/schools/filters-visibility.util';
import {
  buildPublicFeedDateWhere,
  parseFeedDateTzOffsetMinutes,
  parsePublicFeedDateFilterMode,
} from './modules/events/event-feed-date-filter.util';

/** Fields returned by GET /events/approved and /events/scheduled (avoids implicit full-model loads). */
const PUBLIC_APPROVED_EVENT_SELECT = {
  id: true,
  schoolId: true,
  title: true,
  description: true,
  externalLink: true,
  eventDate: true,
  eventStartTime: true,
  eventEndTime: true,
  eventLocation: true,
  actionButtons: true,
  commentsEnabled: true,
  imageUrls: true,
  status: true,
  publishedAt: true,
  publishAt: true,
  createdAt: true,
  updatedAt: true,
  school: { select: { name: true, image: true } },
  subCategory: { select: { id: true, name: true } },
} as const;

@Controller('events')
export class EventsPublicController {
  constructor(
    private prisma: PrismaService,
    private publishedBlogs: PublishedBlogsService,
  ) {}

  @Get('external-categories')
  async getExternalCategories() {
    try {
      return await (this.prisma as any).externalCategory.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, description: true, sortOrder: true },
      });
    } catch {
      return [];
    }
  }

  /** True when the school has at least one approved external pipeline category. */
  @Get('school-external-enabled')
  async getSchoolExternalEnabled(@Query('schoolId') schoolId?: string) {
    const sid = typeof schoolId === 'string' ? schoolId.trim() : '';
    if (!sid) return { enabled: false };
    try {
      const count = await this.prisma.externalCategorySchoolPipelineRequest.count({
        where: { schoolId: sid, status: 'approved' },
      });
      return { enabled: count > 0 };
    } catch {
      return { enabled: false };
    }
  }

  @Get('categories')
  async getCategoriesBySchool(@Query('schoolId') schoolId: string) {
    const sid = typeof schoolId === 'string' ? schoolId.trim() : '';
    if (!sid) return [];
    return this.prisma.category.findMany({
      where: { schoolId: sid },
      select: {
        id: true,
        name: true,
        subcategories: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  /** Same Event table as category-admin/events/approved; returns all approved events (all schools) when no schoolId. Used by public /events page (guest + logged-in). */
  @Get('approved')
  async findApproved(
    @Query('schoolId') schoolId?: string,
    @Query('subCategoryIds') subCategoryIdsStr?: string,
    @Query('date') dateStr?: string,
    @Query('tzOffset') tzOffsetStr?: string,
    @Query('dateMode') dateModeStr?: string,
    @Query('limit') limitStr?: string,
    @Query('cursorUpdatedAt') cursorUpdatedAt?: string,
    @Query('cursorId') cursorId?: string,
  ) {
    const subCategoryIds =
      subCategoryIdsStr && subCategoryIdsStr.trim()
        ? subCategoryIdsStr.split(',').map((id) => id.trim()).filter(Boolean)
        : undefined;
    const sid = typeof schoolId === 'string' ? schoolId.trim() : '';
    const date = typeof dateStr === 'string' ? dateStr.trim() : '';
    const tzOffset = parseFeedDateTzOffsetMinutes(tzOffsetStr);
    const dateMode = parsePublicFeedDateFilterMode(dateModeStr);
    const feedDateWhere = buildPublicFeedDateWhere(date, tzOffset, dateMode);
    const baseWhere = {
      status: { in: [...EVENT_PUBLIC_STATUSES] },
      ...(sid ? { schoolId: sid } : {}),
      ...(subCategoryIds?.length
        ? { subCategoryId: { in: subCategoryIds } }
        : {}),
      ...(feedDateWhere ?? {}),
    };

    const DEFAULT_LIMIT = 100;
    const MAX_LIMIT = 500;
    let take = DEFAULT_LIMIT;
    if (limitStr != null && String(limitStr).trim() !== '') {
      const parsed = Number.parseInt(String(limitStr), 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        take = Math.min(parsed, MAX_LIMIT);
      }
    }

    const cursorAt =
      typeof cursorUpdatedAt === 'string' && cursorUpdatedAt.trim()
        ? new Date(cursorUpdatedAt.trim())
        : null;
    const cursorIdTrimmed =
      typeof cursorId === 'string' && cursorId.trim() ? cursorId.trim() : null;
    const cursorValid =
      cursorAt != null && !Number.isNaN(cursorAt.getTime()) && Boolean(cursorIdTrimmed);

    const where = cursorValid
      ? {
          AND: [
            baseWhere,
            {
              OR: [
                { updatedAt: { lt: cursorAt! } },
                { updatedAt: cursorAt!, id: { lt: cursorIdTrimmed! } },
              ],
            },
          ],
        }
      : baseWhere;

    try {
      const list = await this.prisma.event.findMany({
        where,
        select: PUBLIC_APPROVED_EVENT_SELECT,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take,
      });
      if (process.env.LOG_EVENTS_APPROVED === '1') {
        console.log(
          `[Events] GET /events/approved${sid ? ` schoolId=${sid}` : ''}: returning ${list.length} (limit ${take})`,
        );
      }
      return list;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[Events] GET /events/approved error:', message, err);
      throw new HttpException(
        { statusCode: 500, message: 'Failed to load approved events' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /** Approved events waiting for publishAt (category-admin approved, not yet live). Public calendar use. */
  @Get('scheduled')
  async findScheduledApproved(@Query('schoolId') schoolId?: string) {
    const sid = typeof schoolId === 'string' ? schoolId.trim() : '';
    if (!sid) return [];

    try {
      return await this.prisma.event.findMany({
        where: {
          status: { in: [...EVENT_SCHEDULED_STATUSES] },
          schoolId: sid,
          publishAt: { not: null },
        },
        select: PUBLIC_APPROVED_EVENT_SELECT,
        orderBy: { publishAt: 'asc' },
        take: 500,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[Events] GET /events/scheduled error:', message, err);
      throw new HttpException(
        { statusCode: 500, message: 'Failed to load scheduled events' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /** Upcoming/scheduled posts by date/range (school admin created). Public, no auth.
   * - date=YYYY-MM-DD (single day)
   * - from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive range)
   */
  @Get('upcoming')
  async getUpcomingByDate(
    @Query('date') dateStr?: string,
    @Query('from') fromStr?: string,
    @Query('to') toStr?: string,
    @Query('schoolId') schoolId?: string,
  ) {
    let dayStart: Date;
    let dayEnd: Date;

    const from = typeof fromStr === 'string' ? fromStr.trim() : '';
    const to = typeof toStr === 'string' ? toStr.trim() : '';
    const date = typeof dateStr === 'string' ? dateStr.trim() : '';
    const sid = typeof schoolId === 'string' ? schoolId.trim() : '';

    if (from && to) {
      dayStart = new Date(`${from}T12:00:00.000Z`);
      dayEnd = new Date(`${to}T12:00:00.000Z`);
    } else if (date) {
      // UpcomingPost.scheduledTo is stored as DATE at noon UTC (see UpcomingPostsService).
      dayStart = new Date(`${date}T12:00:00.000Z`);
      dayEnd = dayStart;
    } else {
      return [];
    }

    if (Number.isNaN(dayStart.getTime()) || Number.isNaN(dayEnd.getTime())) return [];
    if (dayStart > dayEnd) return [];

    const scheduledFilter =
      from && to
        ? { scheduledTo: { gte: dayStart, lte: dayEnd } }
        : { scheduledTo: dayStart };

    return this.prisma.upcomingPost.findMany({
      where: {
        ...scheduledFilter,
        ...(sid ? { schoolId: sid } : {}),
      },
      include: {
        school: { select: { id: true, name: true, image: true } },
        category: { select: { id: true, name: true } },
        subCategory: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Public like, comment, and saved counts for event IDs (no auth). Optional dateFrom/dateTo (YYYY-MM-DD) filter engagement by when the action happened. */
  @Get('engagement-counts')
  async getEngagementCounts(
    @Query('eventIds') eventIdsStr?: string,
    @Query('dateFrom') dateFromStr?: string,
    @Query('dateTo') dateToStr?: string,
  ) {
    const eventIds =
      eventIdsStr && eventIdsStr.trim()
        ? eventIdsStr.split(',').map((id) => id.trim()).filter(Boolean)
        : [];
    if (eventIds.length === 0) {
      return {
        likes: {} as Record<string, number>,
        commentCounts: {} as Record<string, number>,
        savedCounts: {} as Record<string, number>,
      };
    }

    const eventFilter = { eventId: { in: eventIds } };
    let dateFilter: { createdAt?: { gte?: Date; lte?: Date } } = {};
    if (dateFromStr && typeof dateFromStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateFromStr.trim())) {
      dateFilter.createdAt = { ...dateFilter.createdAt, gte: new Date(dateFromStr.trim() + 'T00:00:00.000Z') };
    }
    if (dateToStr && typeof dateToStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateToStr.trim())) {
      dateFilter.createdAt = { ...dateFilter.createdAt, lte: new Date(dateToStr.trim() + 'T23:59:59.999Z') };
    }
    const whereLike = { ...eventFilter, ...(Object.keys(dateFilter).length ? dateFilter : {}) };
    const whereComment = { ...eventFilter, ...(Object.keys(dateFilter).length ? dateFilter : {}) };
    const whereSaved = { ...eventFilter, ...(Object.keys(dateFilter).length ? dateFilter : {}) };

    const [likeCounts, commentCounts, savedCounts] = await Promise.all([
      this.prisma.eventLike.groupBy({
        by: ['eventId'],
        where: whereLike,
        _count: { eventId: true },
      }),
      this.prisma.eventComment.groupBy({
        by: ['eventId'],
        where: whereComment,
        _count: { eventId: true },
      }),
      this.prisma.userSavedEvent.groupBy({
        by: ['eventId'],
        where: whereSaved,
        _count: { eventId: true },
      }),
    ]);

    const likes: Record<string, number> = {};
    eventIds.forEach((id) => (likes[id] = 0));
    likeCounts.forEach((g) => (likes[g.eventId] = g._count.eventId));
    const commentCountsMap: Record<string, number> = {};
    eventIds.forEach((id) => (commentCountsMap[id] = 0));
    commentCounts.forEach((g) => (commentCountsMap[g.eventId] = g._count.eventId));
    const savedCountsMap: Record<string, number> = {};
    eventIds.forEach((id) => (savedCountsMap[id] = 0));
    savedCounts.forEach((g) => (savedCountsMap[g.eventId] = g._count.eventId));
    return { likes, commentCounts: commentCountsMap, savedCounts: savedCountsMap };
  }

  /** Active banner ads: startAt <= now <= endAt. Optional schoolId to filter by school. For guests and logged-in users. */
  @Get('banner-ads')
  async getActiveBannerAds(@Query('schoolId') schoolId?: string) {
    const now = new Date();
    const sid = typeof schoolId === 'string' ? schoolId.trim() : '';
    const list = await this.prisma.bannerAd.findMany({
      where: {
        startAt: { lte: now },
        endAt: { gte: now },
        ...(sid ? { schoolId: sid } : {}),
      },
      select: {
        id: true,
        imageUrl: true,
        externalLink: true,
        startAt: true,
        endAt: true,
        schoolId: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return list;
  }

  /** Record a view for a banner ad (public, no auth). Ad must be active. */
  @Post('banner-ads/:id/view')
  async recordBannerAdView(@Param('id') id: string) {
    const now = new Date();
    const ad = await this.prisma.bannerAd.findFirst({
      where: { id, startAt: { lte: now }, endAt: { gte: now } },
    });
    if (!ad) return { ok: false };
    await this.prisma.bannerAdEvent.create({ data: { bannerAdId: id, eventType: 'view' } });
    return { ok: true };
  }

  /** Record a click for a banner ad and return redirect URL (public, no auth). Ad must be active. */
  @Post('banner-ads/:id/click')
  async recordBannerAdClick(@Param('id') id: string): Promise<{ ok: boolean; redirectUrl?: string | null }> {
    const now = new Date();
    const ad = await this.prisma.bannerAd.findFirst({
      where: { id, startAt: { lte: now }, endAt: { gte: now } },
      select: { externalLink: true },
    });
    if (!ad) return { ok: false };
    await this.prisma.bannerAdEvent.create({ data: { bannerAdId: id, eventType: 'click' } });
    return { ok: true, redirectUrl: ad.externalLink ?? null };
  }

  /** Active sponsored ads: startAt <= now <= endAt. Optional schoolId. Same UI as news, light blue bg, "Ad" badge. */
  @Get('sponsored-ads')
  async getActiveSponsoredAds(@Query('schoolId') schoolId?: string) {
    const now = new Date();
    const sid = typeof schoolId === 'string' ? schoolId.trim() : '';
    const list = await this.prisma.sponsoredAd.findMany({
      where: {
        startAt: { lte: now },
        endAt: { gte: now },
        ...(sid ? { schoolId: sid } : {}),
      },
      include: { school: { select: { id: true, name: true, image: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return list;
  }

  @Post('sponsored-ads/:id/view')
  async recordSponsoredAdView(@Param('id') id: string) {
    const now = new Date();
    const ad = await this.prisma.sponsoredAd.findFirst({
      where: { id, startAt: { lte: now }, endAt: { gte: now } },
    });
    if (!ad) return { ok: false };
    await this.prisma.sponsoredAdEvent.create({ data: { sponsoredAdId: id, eventType: 'view' } });
    return { ok: true };
  }

  @Post('sponsored-ads/:id/click')
  async recordSponsoredAdClick(@Param('id') id: string): Promise<{ ok: boolean; redirectUrl?: string | null }> {
    const now = new Date();
    const ad = await this.prisma.sponsoredAd.findFirst({
      where: { id, startAt: { lte: now }, endAt: { gte: now } },
      select: { externalLink: true },
    });
    if (!ad) return { ok: false };
    await this.prisma.sponsoredAdEvent.create({ data: { sponsoredAdId: id, eventType: 'click' } });
    return { ok: true, redirectUrl: ad.externalLink ?? null };
  }

  /** Published blogs — delegates to PublishedBlogsService (same as GET /public/blogs). */
  @Get('blogs')
  blogsPublished(
    @Query('schoolId') schoolId?: string,
    @Query('q') q?: string,
    @Query('from') fromStr?: string,
    @Query('to') toStr?: string,
    @Query('subCategoryIds') subCategoryIds?: string,
    @Query('limit') limit?: string,
    @Query('cursorUpdatedAt') cursorUpdatedAt?: string,
    @Query('cursorId') cursorId?: string,
  ) {
    return this.publishedBlogs.listPublishedBlogs(
      schoolId,
      q,
      fromStr,
      toStr,
      subCategoryIds,
      { limit, cursorUpdatedAt, cursorId },
    );
  }

  @Get('published-blogs')
  blogsPublishedLegacy(
    @Query('schoolId') schoolId?: string,
    @Query('q') q?: string,
    @Query('from') fromStr?: string,
    @Query('to') toStr?: string,
    @Query('subCategoryIds') subCategoryIds?: string,
    @Query('limit') limit?: string,
    @Query('cursorUpdatedAt') cursorUpdatedAt?: string,
    @Query('cursorId') cursorId?: string,
  ) {
    return this.publishedBlogs.listPublishedBlogs(
      schoolId,
      q,
      fromStr,
      toStr,
      subCategoryIds,
      { limit, cursorUpdatedAt, cursorId },
    );
  }

  @Get('blog/:id')
  blogById(@Param('id') id: string) {
    return this.publishedBlogs.getPublishedBlogById(id);
  }

  /** Public: whether filter UI should show for a school (clients also pass login state). */
  @Get('school-filter-settings')
  async getSchoolFilterSettings(@Query('schoolId') schoolId?: string) {
    const sid = typeof schoolId === 'string' ? schoolId.trim() : '';
    if (!sid) {
      const guestFilterSchool = await this.prisma.schoolFeature.findFirst({
        where: {
          isEnabled: true,
          feature: { code: FILTERS_FEATURE_CODE },
          school: {
            isActive: true,
            filtersVisibility: { in: ['BEFORE_LOGIN', 'BOTH'] },
          },
        },
        select: { schoolId: true },
      });
      return {
        filtersEnabled: !!guestFilterSchool,
        filtersVisibility: guestFilterSchool ? ('BEFORE_LOGIN' as const) : null,
      };
    }
    const school = await this.prisma.school.findUnique({
      where: { id: sid },
      select: {
        filtersVisibility: true,
        features: {
          where: { isEnabled: true },
          select: { feature: { select: { code: true } } },
        },
      },
    });
    if (!school) {
      return { filtersEnabled: false, filtersVisibility: null };
    }
    const filtersEnabled = school.features.some(
      (sf) => sf.feature.code === FILTERS_FEATURE_CODE,
    );
    return {
      filtersEnabled,
      filtersVisibility: filtersEnabled ? school.filtersVisibility : null,
    };
  }
}
