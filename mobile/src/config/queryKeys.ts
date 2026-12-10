/**
 * Multi-tenant TanStack Query keys — keep aligned with web/src/config/queryKeys.ts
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
        mode: 'mySchool' | 'external' | 'allSchools',
        subCategoryIdsKey: string,
      ) =>
        [
          'public',
          'events',
          'approved',
          schoolId ?? 'all',
          mode,
          subCategoryIdsKey,
        ] as const,
      categories: (schoolId: string) => ['public', 'events', 'categories', schoolId] as const,
      externalCategories: ['public', 'events', 'external-categories'] as const,
      upcoming: (schoolId: string | 'all', dateKey: string) =>
        ['public', 'events', 'upcoming', schoolId, dateKey] as const,
    },
    blogs: (schoolId: string | 'all', searchKey: string) =>
      ['public', 'blogs', schoolId, searchKey] as const,
    bannerAds: (schoolId: string | undefined) =>
      ['public', 'banner-ads', schoolId ?? 'all'] as const,
    sponsoredAds: (schoolId: string | undefined) =>
      ['public', 'sponsored-ads', schoolId ?? 'all'] as const,
  },
  user: {
    messagesUnread: (userId: string | undefined) =>
      ['user', 'messages', 'unread', userId ?? 'guest'] as const,
  },
} as const;