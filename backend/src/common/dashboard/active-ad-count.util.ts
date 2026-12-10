import type { Prisma } from '@prisma/client';

/** Ads currently within their schedule window (inclusive). */
export function activeAdWhere(now: Date): { startAt: { lte: Date }; endAt: { gte: Date } } {
  return { startAt: { lte: now }, endAt: { gte: now } };
}

export type PrismaAdCountClient = {
  bannerAd: { count: (args: { where: Prisma.BannerAdWhereInput }) => Promise<number> };
  sponsoredAd: { count: (args: { where: Prisma.SponsoredAdWhereInput }) => Promise<number> };
};

export async function countAdsForSchool(
  prisma: PrismaAdCountClient,
  schoolId: string,
  now = new Date(),
): Promise<{
  bannerTotal: number;
  sponsoredTotal: number;
  bannerActive: number;
  sponsoredActive: number;
}> {
  const base = { schoolId };
  const active = activeAdWhere(now);
  const [bannerTotal, sponsoredTotal, bannerActive, sponsoredActive] = await Promise.all([
    prisma.bannerAd.count({ where: base }),
    prisma.sponsoredAd.count({ where: base }),
    prisma.bannerAd.count({ where: { ...base, ...active } }),
    prisma.sponsoredAd.count({ where: { ...base, ...active } }),
  ]);
  return { bannerTotal, sponsoredTotal, bannerActive, sponsoredActive };
}