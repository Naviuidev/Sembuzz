/** Keep in sync with web/src/config/queryStaleTimes.ts — Phase 4.4 */

export const QUERY_STALE_RANGES_MS = {
  publicCategories: { min: 5 * 60_000, max: 15 * 60_000 },
  publicSchoolMetadata: { min: 5 * 60_000, max: 15 * 60_000 },
  publicEventFeeds: { min: 30_000, max: 60_000 },
  publicBlogs: { min: 60_000, max: 5 * 60_000 },
  dashboardAggregates: { min: 15_000, max: 60_000 },
  publicAdvertisements: { min: 30_000, max: 60_000 },
} as const;

export const queryStaleTimes = {
  categoryTree: 10 * 60_000,
  externalCategories: 10 * 60_000,
  publicSchools: 10 * 60_000,
  schoolFilterSettings: 10 * 60_000,
  schoolExternalEnabled: 10 * 60_000,
  publicEventsFeed: 45_000,
  publishedBlogs: 3 * 60_000,
  upcomingPosts: 2 * 60_000,
  bannerAds: 45_000,
  sponsoredAds: 45_000,
  adminDashboard: 30_000,
  sensitive: {
    messagingUnread: 10_000,
    notificationsUnread: 10_000,
    authProfile: 0,
  },
} as const;