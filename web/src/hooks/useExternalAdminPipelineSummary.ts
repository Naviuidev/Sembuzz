import { useQuery } from '@tanstack/react-query';
import { protectedQueryKey } from '../config/protectedQueryKey';
import { queryStaleTimes } from '../config/queryStaleTimes';
import { useExternalAdminAuth } from '../contexts/ExternalAdminAuthContext';
import { externalAdminPipelineService } from '../services/external-admin-pipeline.service';
import { refetchIntervalWhenVisible } from '../utils/refetchWhenVisible';

export function useExternalAdminPipelineSummary() {
  const { user } = useExternalAdminAuth();
  const adminId = user?.id ?? '';

  return useQuery({
    queryKey: protectedQueryKey.externalAdmin.pipelineSummary(adminId),
    queryFn: externalAdminPipelineService.summary,
    enabled: Boolean(adminId),
    staleTime: queryStaleTimes.sensitive.notificationsUnread,
    refetchInterval: refetchIntervalWhenVisible(60_000),
  });
}