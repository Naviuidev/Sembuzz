/**
 * Initial TanStack staleTime values (Phase 4.4) — tune from metrics, not guesses.
 * docs/performance/CACHING_ARCHITECTURE.md §4.4
 */

export const QUERY_STALE_RANGES_MS = {
  publicCategories: { min: 5 * 60_000, max: 15 * 60_000 },
  publicSchoolMetadata: { min: 5 * 60_000, max: 15 * 60_000 },
  publicEventFeeds: { min: 30_000, max: 60_000 },
  publicBlogs: { min: 60_000, max: 5 * 60_000 },
  dashboardAggregates: { min: 15_000, max: 60_000 },
  publicAdvertisements: { min: 30_000, max: 60_000 },
} as const;

/** Do not raise without a safe invalidation strategy (§4.3). */
export const queryStaleTimes = {
  /** Public categories + nested subcategories (range 5–15 min) */
  categoryTree: 10 * 60_000,
  externalCategories: 10 * 60_000,
  /** Schools list, filter-settings, external-enabled (range 5–15 min) */
  publicSchools: 10 * 60_000,
  schoolFilterSettings: 10 * 60_000,
  schoolExternalEnabled: 10 * 60_000,
  /** Approved / infinite feed (range 30–60 s) */
  publicEventsFeed: 45_000,
  publicEventsScheduled: 45_000,
  /** Published blogs list (range 1–5 min) */
  publishedBlogs: 3 * 60_000,
  upcomingPosts: 2 * 60_000,
  /** Banner / sponsored on home (range 30–60 s) */
  bannerAds: 45_000,
  sponsoredAds: 45_000,
  /** Admin dashboard summary cards (range 15–60 s); align with server ADMIN_DASHBOARD_CACHE_MS */
  adminDashboard: 30_000,
  masterAdminOverview: 45_000,
  /**
   * Permissions, auth profile, unread counts — short TTL only;
   * prefer refetchInterval + invalidation, not long staleTime.
   */
  sensitive: {
    messagingUnread: 10_000,
    notificationsUnread: 10_000,
    authProfile: 0,
  },
} as const;