/**
 * TanStack keys for authenticated portals — never use `public.*` prefixes here.
 * docs/performance/CACHING_ARCHITECTURE.md §4.2
 */

export const protectedQueryKey = {
  schoolAdmin: {
    dashboardSummary: (schoolId: string, adminId: string) =>
      ['school-admin', 'dashboard', 'summary', schoolId, adminId] as const,
    externalPipelinePendingCount: (schoolId: string, adminId: string) =>
      ['school-admin', schoolId, adminId, 'external-pipeline', 'pending-count'] as const,
    externalPostRequestsPendingCount: (schoolId: string, adminId: string) =>
      ['school-admin', schoolId, adminId, 'external-post-requests', 'pending-count'] as const,
  },
  subCategoryAdmin: {
    dashboardStats: (schoolId: string, adminId: string) =>
      ['subcategory-admin', 'dashboard', 'stats', schoolId, adminId] as const,
    externalLinkPendingCount: (schoolId: string, adminId: string) =>
      ['subcategory-admin', schoolId, adminId, 'external-config', 'link-pending'] as const,
    externalPostPendingCount: (schoolId: string, adminId: string) =>
      ['subcategory-admin', schoolId, adminId, 'external-config', 'post-pending'] as const,
  },
  externalAdmin: {
    pipelineSummary: (adminId: string) =>
      ['external-admin', adminId, 'pipeline', 'summary'] as const,
  },
  masterAdmin: {
    schoolOverviewSummary: (schoolId: string, actorSub: string, actorRole: string) =>
      ['master-admin', 'schools', schoolId, 'overview-summary', actorSub, actorRole] as const,
    schoolOverview: (schoolId: string, actorSub: string, actorRole: string) =>
      ['master-admin', 'schools', schoolId, 'overview', actorSub, actorRole] as const,
  },
} as const;