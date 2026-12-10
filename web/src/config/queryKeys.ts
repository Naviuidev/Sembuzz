/**
 * Multi-tenant TanStack Query keys — prefix `invalidateQueries` on these roots.
 * See docs/performance/CACHING_ARCHITECTURE.md
 */

export const queryKeys = {
  public: {
    schools: ['user', 'auth', 'schools'] as const,
    schoolFilterSettings: (schoolId: string | 'guest') =>
      ['public', 'school-filter-settings', schoolId] as const,
    schoolExternalEnabled: (schoolId: string) =>
      ['public', 'school-external-enabled', schoolId] as const,
    events: {
      approvedRoot: ['public', 'events', 'approved'] as const,
      approved: (
        schoolId: string | undefined,
        extra?: Record<string, string | number | undefined>,
      ) => ['public', 'events', 'approved', schoolId ?? 'all', ...(extra ? [extra] : [])] as const,
      /** Category tree includes nested subcategories — single source for hierarchy */
      categories: (schoolId: string) => ['public', 'events', 'categories', schoolId] as const,
      externalCategories: ['public', 'events', 'external-categories'] as const,
      upcoming: (schoolId: string | 'all', dateKey: string) =>
        ['public', 'events', 'upcoming', schoolId, dateKey] as const,
      engagement: ['public', 'events', 'engagement'] as const,
    },
    blogs: (schoolId: string | 'all', searchKey: string) =>
      ['public', 'blogs', schoolId, searchKey] as const,
    bannerAds: (schoolId: string | undefined) =>
      ['public', 'banner-ads', schoolId ?? 'all'] as const,
    sponsoredAds: (schoolId: string | undefined) =>
      ['public', 'sponsored-ads', schoolId ?? 'all'] as const,
  },
  masterAdmin: {
    dashboard: {
      summary: (actorSub: string | undefined) =>
        ['master-admin', 'dashboard', 'summary', actorSub] as const,
      recentSchools: (actorSub: string | undefined) =>
        ['master-admin', 'dashboard', 'recent-schools', actorSub] as const,
    },
    schoolOverview: (schoolId: string, actorSub: string, actorRole: string) =>
      ['master-admin', 'schools', schoolId, 'overview', actorSub, actorRole] as const,
  },
  schoolAdmin: {
    /** Prefer protectedQueryKey.schoolAdmin.dashboardSummary(schoolId, adminId) */
    dashboardSummary: (schoolId: string, adminId: string) =>
      ['school-admin', 'dashboard', 'summary', schoolId, adminId] as const,
  },
  categoryAdmin: {
    dashboardStats: (userId: string | undefined) =>
      ['category-admin', 'dashboard', 'stats', userId] as const,
  },
} as const;