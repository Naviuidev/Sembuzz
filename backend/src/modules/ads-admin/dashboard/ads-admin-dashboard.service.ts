import { Injectable, OnModuleInit } from '@nestjs/common';
import { BoundedTtlCache } from '../../../common/cache/bounded-ttl-cache';
import { activeAdWhere } from '../../../common/dashboard/active-ad-count.util';
import { registerAdminDashboardCacheInvalidator } from '../../../common/dashboard/admin-dashboard-cache.registry';
import { PrismaService } from '../../../prisma/prisma.service';

const CACHE_TTL_MS = Number(process.env.ADMIN_DASHBOARD_CACHE_MS ?? 30_000);
const CACHE_MAX = Number(process.env.ADMIN_DASHBOARD_CACHE_MAX ?? 48);

@Injectable()
export class AdsAdminDashboardService implements OnModuleInit {
  private readonly cache = new BoundedTtlCache<Record<string, unknown>>(CACHE_MAX, CACHE_TTL_MS);

  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    registerAdminDashboardCacheInvalidator((hint) => {
      const sid = hint.schoolId?.trim();
      if (!sid) return;
      this.cache.deleteMatching((key) => key.includes(`:${sid}`));
    });
  }

  async getSummary(adsAdminId: string) {
    const admin = await this.prisma.adsAdmin.findUnique({
      where: { id: adsAdminId },
      select: { schoolId: true },
    });
    if (!admin?.schoolId) {
      return this.emptySummary();
    }

    const key = `ads:${adsAdminId}:${admin.schoolId}`;
    const cached = this.cache.get(key);
    if (cached) return cached as Awaited<ReturnType<AdsAdminDashboardService['buildSummary']>>;

    const built = await this.buildSummary(adsAdminId);
    this.cache.set(key, built);
    return built;
  }

  private emptySummary() {
    return {
      bannerTotal: 0,
      sponsoredTotal: 0,
      bannerActive: 0,
      sponsoredActive: 0,
      total: 0,
      activeTotal: 0,
    };
  }

  private async buildSummary(adsAdminId: string) {
    const now = new Date();
    const active = activeAdWhere(now);
    const [bannerTotal, sponsoredTotal, bannerActive, sponsoredActive] = await Promise.all([
      this.prisma.bannerAd.count({ where: { adsAdminId } }),
      this.prisma.sponsoredAd.count({ where: { adsAdminId } }),
      this.prisma.bannerAd.count({ where: { adsAdminId, ...active } }),
      this.prisma.sponsoredAd.count({ where: { adsAdminId, ...active } }),
    ]);
    return {
      bannerTotal,
      sponsoredTotal,
      bannerActive,
      sponsoredActive,
      total: bannerTotal + sponsoredTotal,
      activeTotal: bannerActive + sponsoredActive,
    };
  }
}