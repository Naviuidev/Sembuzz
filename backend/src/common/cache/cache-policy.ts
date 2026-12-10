/**
 * Documented in-memory cache limits for single PM2 worker (Phase 4).
 * Services read env with these defaults; tune on VPS only after heap / P95 review.
 */

/** Phase 4.4 suggested server TTL band for dashboard-style aggregates: 15–60 s. */
export const SERVER_DASHBOARD_TTL_RANGE_MS = { min: 15_000, max: 60_000 } as const;

export const CACHE_POLICY = {
  adminDashboard: {
    ttlMsEnv: 'ADMIN_DASHBOARD_CACHE_MS',
    maxEntriesEnv: 'ADMIN_DASHBOARD_CACHE_MAX',
    defaultTtlMs: 30_000,
    defaultMaxEntries: 48,
    ttlRangeMs: SERVER_DASHBOARD_TTL_RANGE_MS,
  },
  masterAdminOverview: {
    ttlMsEnv: 'MASTER_ADMIN_OVERVIEW_CACHE_MS',
    maxEntriesEnv: 'MASTER_ADMIN_OVERVIEW_CACHE_MAX',
    defaultTtlMs: 45_000,
    defaultMaxEntries: 64,
    ttlRangeMs: SERVER_DASHBOARD_TTL_RANGE_MS,
  },
  /** Order-of-magnitude guardrail for KVM 1 — BoundedTtlCache enforces max entries. */
  estimatedHeapBudgetBytes: 12 * 1024 * 1024,
} as const;