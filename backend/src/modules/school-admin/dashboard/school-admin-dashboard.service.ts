import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { buildProtectedServerCacheKey } from '../../../common/cache/protected-cache-key.util';
import { BoundedTtlCache } from '../../../common/cache/bounded-ttl-cache';
import { registerAdminDashboardCacheInvalidator } from '../../../common/dashboard/admin-dashboard-cache.registry';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  EVENT_PUBLIC_STATUSES,
  EVENT_SCHEDULED_STATUSES,
  EVENT_STATUS,
} from '../../events/event-publishing.constants';

const CACHE_TTL_MS = Number(process.env.ADMIN_DASHBOARD_CACHE_MS ?? 30_000);
const CACHE_MAX = Number(process.env.ADMIN_DASHBOARD_CACHE_MAX ?? 48);

@Injectable()
export class SchoolAdminDashboardService implements OnModuleInit {
  private readonly cache = new BoundedTtlCache<Record<string, unknown>>(CACHE_MAX, CACHE_TTL_MS);

  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    registerAdminDashboardCacheInvalidator((hint) => {
      const sid = hint.schoolId?.trim();
      if (!sid) return;
      this.cache.deleteMatching((key) => key.includes(`school:${sid}`));
    });
  }

  /** schoolId must be the JWT school after SchoolAdminGuard — cache is per-tenant only. */
  async getSummary(schoolId: string) {
    const sid = schoolId?.trim();
    if (!sid) {
      throw new BadRequestException('School context required');
    }
    const key = buildProtectedServerCacheKey(
      { portal: 'school-admin', schoolId: sid },
      'dashboard-summary',
    );
    const cached = this.cache.get(key);
    if (cached) return cached as Awaited<ReturnType<SchoolAdminDashboardService['buildSummary']>>;
    const built = await this.buildSummary(sid);
    this.cache.set(key, built);
    return built;
  }

  private async buildSummary(schoolId: string) {
    const schoolFilter = { schoolId };
    const approvedStudentWhere = {
      schoolId,
      registrationMethod: 'gmail',
      status: { in: ['active', 'banned'] },
    };

    const [
      pendingApprovals,
      approvedStudents,
      postsTotal,
      postsPublished,
      postsScheduled,
      postsDraft,
      postsPending,
      upcoming,
      pipelinePending,
      postRequestsPending,
      openHelp,
      messagingPending,
    ] = await Promise.all([
      this.prisma.user.count({ where: { schoolId, status: 'pending_approval' } }),
      this.prisma.user.count({ where: approvedStudentWhere }),
      this.prisma.event.count({ where: schoolFilter }),
      this.prisma.event.count({
        where: { ...schoolFilter, status: { in: [...EVENT_PUBLIC_STATUSES] } },
      }),
      this.prisma.event.count({
        where: { ...schoolFilter, status: { in: [...EVENT_SCHEDULED_STATUSES] } },
      }),
      this.prisma.event.count({ where: { ...schoolFilter, status: EVENT_STATUS.DRAFT } }),
      this.prisma.event.count({ where: { ...schoolFilter, status: 'pending' } }),
      this.prisma.upcomingPost.count({ where: schoolFilter }),
      this.prisma.externalCategorySchoolPipelineRequest.count({
        where: { schoolId, status: 'pending' },
      }),
      this.prisma.externalSchoolPostRequest.count({ where: { schoolId, status: 'pending' } }),
      this.prisma.userHelpQuery.count({ where: { schoolId, status: 'open' } }),
      this.countMessagingPending(schoolId),
    ]);

    return {
      students: { pendingApprovals, approved: approvedStudents },
      posts: {
        total: postsTotal,
        published: postsPublished,
        scheduled: postsScheduled,
        draft: postsDraft,
        pending: postsPending,
      },
      upcoming,
      external: {
        pipelinePending,
        postRequestsPending,
        pendingTotal: pipelinePending + postRequestsPending,
      },
      userHelp: { open: openHelp },
      messaging: { pendingTotal: messagingPending },
    };
  }

  private async countMessagingPending(schoolId: string): Promise<number> {
    const [club, student, clubDel, studentDel] = await Promise.all([
      this.prisma.clubGroupChatRequest.count({ where: { schoolId, status: 'pending' } }),
      this.prisma.studentChatGroupRequest.count({ where: { schoolId, status: 'pending' } }),
      this.prisma.clubGroupChatDeleteRequest.count({ where: { schoolId, status: 'pending' } }),
      this.prisma.studentChatGroupDeleteRequest.count({ where: { schoolId, status: 'pending' } }),
    ]);
    return club + student + clubDel + studentDel;
  }
}