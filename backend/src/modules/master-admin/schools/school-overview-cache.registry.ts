import { invalidateAdminDashboardCaches } from '../../../common/dashboard/admin-dashboard-cache.registry';

/** Avoid circular imports — mutation sites call this after school-scoped writes. */
let invalidateFn: ((schoolId: string) => void) | null = null;

export function registerSchoolOverviewCacheInvalidator(fn: (schoolId: string) => void): void {
  invalidateFn = fn;
}

export function invalidateSchoolOverviewCache(schoolId: string): void {
  const sid = String(schoolId ?? '').trim();
  if (!sid) return;
  if (invalidateFn) invalidateFn(sid);
  invalidateAdminDashboardCaches({ schoolId: sid });
}

/** Phase 4.3 — L1 bust (overview + admin dashboard summaries) after school-scoped writes. */
export const invalidateSchoolScopedServerCaches = invalidateSchoolOverviewCache;