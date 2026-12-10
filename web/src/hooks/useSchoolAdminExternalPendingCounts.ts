import { useQuery } from '@tanstack/react-query';
import { protectedQueryKey } from '../config/protectedQueryKey';
import { queryStaleTimes } from '../config/queryStaleTimes';
import { useSchoolAdminAuth } from '../contexts/SchoolAdminAuthContext';
import { schoolAdminExternalPipelineService } from '../services/school-admin-external-pipeline.service';
import { schoolAdminExternalPostRequestsService } from '../services/school-admin-external-post-requests.service';
import { refetchIntervalWhenVisible } from '../utils/refetchWhenVisible';

/** Shared sidebar badge counts — one cache entry per school admin session. */
export function useSchoolAdminExternalPendingCounts() {
  const { user } = useSchoolAdminAuth();
  const schoolId = user?.schoolId ?? '';
  const adminId = user?.id ?? '';
  const enabled = Boolean(schoolId && adminId);

  const pipeline = useQuery({
    queryKey: protectedQueryKey.schoolAdmin.externalPipelinePendingCount(schoolId, adminId),
    queryFn: schoolAdminExternalPipelineService.pendingCount,
    enabled,
    staleTime: queryStaleTimes.sensitive.notificationsUnread,
    refetchInterval: refetchIntervalWhenVisible(60_000),
  });

  const postRequests = useQuery({
    queryKey: protectedQueryKey.schoolAdmin.externalPostRequestsPendingCount(schoolId, adminId),
    queryFn: schoolAdminExternalPostRequestsService.pendingCount,
    enabled,
    staleTime: queryStaleTimes.sensitive.notificationsUnread,
    refetchInterval: refetchIntervalWhenVisible(60_000),
  });

  const total = (pipeline.data?.pending ?? 0) + (postRequests.data?.pending ?? 0);

  return { total, pipeline, postRequests };
}