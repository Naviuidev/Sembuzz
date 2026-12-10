import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';
import { protectedQueryKey } from './protectedQueryKey';

/** L0 bust after school-scoped content or config mutations (Phase 4.3). */
export function invalidatePublicSchoolContent(
  queryClient: QueryClient,
  schoolId: string | undefined,
): void {
  const sid = schoolId?.trim();
  void queryClient.invalidateQueries({ queryKey: queryKeys.public.events.approvedRoot });
  void queryClient.invalidateQueries({ queryKey: ['public', 'blogs'] });
  void queryClient.invalidateQueries({ queryKey: ['public', 'events', 'upcoming'] });
  void queryClient.invalidateQueries({ queryKey: ['public', 'banner-ads'] });
  void queryClient.invalidateQueries({ queryKey: ['public', 'sponsored-ads'] });
  if (sid) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.public.events.categories(sid) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.public.schoolFilterSettings(sid) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.public.schoolExternalEnabled(sid) });
  }
}

export function invalidateSchoolAdminPortalCaches(
  queryClient: QueryClient,
  schoolId: string,
  adminId: string,
): void {
  void queryClient.invalidateQueries({
    queryKey: protectedQueryKey.schoolAdmin.dashboardSummary(schoolId, adminId),
  });
  invalidatePublicSchoolContent(queryClient, schoolId);
}

export function invalidateMasterAdminSchoolCaches(
  queryClient: QueryClient,
  schoolId: string,
  actorSub: string,
  actorRole: string,
): void {
  void queryClient.invalidateQueries({
    queryKey: protectedQueryKey.masterAdmin.schoolOverview(schoolId, actorSub, actorRole),
  });
  void queryClient.invalidateQueries({
    queryKey: protectedQueryKey.masterAdmin.schoolOverviewSummary(schoolId, actorSub, actorRole),
  });
  void queryClient.invalidateQueries({ queryKey: ['master-admin', 'dashboard'] });
}

export function clearPortalQueryCaches(queryClient: QueryClient, portalPrefix: string): void {
  void queryClient.removeQueries({ queryKey: [portalPrefix] });
}