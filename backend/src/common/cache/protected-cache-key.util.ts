import { createHash } from 'crypto';

/**
 * Server-side protected cache key segments (Phase 4.2).
 * Always run authorization / scope checks BEFORE get/set on BoundedTtlCache.
 */
export type ProtectedServerCacheScope = {
  /** e.g. school-admin, master-admin, ads-admin */
  portal: string;
  schoolId?: string;
  /** JWT sub or admin row id */
  principalId?: string;
  role?: string;
  /** SMA / assignment scope — stable sorted JSON hashed */
  permissionScope?: Record<string, unknown>;
};

export function hashPermissionScope(scope: Record<string, unknown>): string {
  const sorted: Record<string, unknown> = {};
  for (const k of Object.keys(scope).sort()) {
    sorted[k] = scope[k];
  }
  return createHash('sha256').update(JSON.stringify(sorted)).digest('hex').slice(0, 12);
}

export function buildProtectedServerCacheKey(
  scope: ProtectedServerCacheScope,
  segment: string,
): string {
  const parts: string[] = [scope.portal, segment];
  if (scope.schoolId?.trim()) parts.push(`school:${scope.schoolId.trim()}`);
  if (scope.principalId?.trim()) parts.push(`principal:${scope.principalId.trim()}`);
  if (scope.role?.trim()) parts.push(`role:${scope.role.trim()}`);
  if (scope.permissionScope && Object.keys(scope.permissionScope).length > 0) {
    parts.push(`scope:${hashPermissionScope(scope.permissionScope)}`);
  }
  return parts.join(':');
}