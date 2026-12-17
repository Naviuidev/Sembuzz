/**
 * Admin portal TanStack key prefixes and shared factories (Phase 5.3).
 * Scoped keys live in protectedQueryKey.ts; use these prefixes with clearPortalQueryCaches on logout.
 */

export const portalQueryPrefixes = {
  superAdmin: 'super-admin',
  masterAdmin: 'master-admin',
  schoolAdmin: 'school-admin',
  categoryAdmin: 'category-admin',
  subCategoryAdmin: 'subcategory-admin',
  adsAdmin: 'ads-admin',
  externalAdmin: 'external-admin',
  dataFetchAdmin: 'data-fetch-admin',
  adminActionItems: 'admin-action-items',
} as const;

export type PortalQueryPrefix = (typeof portalQueryPrefixes)[keyof typeof portalQueryPrefixes];