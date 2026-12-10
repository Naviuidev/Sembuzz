export type AdminDashboardInvalidationHint = { schoolId?: string };

const invalidators = new Set<(hint: AdminDashboardInvalidationHint) => void>();

export function registerAdminDashboardCacheInvalidator(
  fn: (hint: AdminDashboardInvalidationHint) => void,
): void {
  invalidators.add(fn);
}

export function invalidateAdminDashboardCaches(hint: AdminDashboardInvalidationHint = {}): void {
  for (const fn of invalidators) {
    try {
      fn(hint);
    } catch {
      // cache invalidation must not break writes
    }
  }
}