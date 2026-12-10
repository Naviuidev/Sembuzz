import { useQuery } from '@tanstack/react-query';
import { protectedQueryKey } from '../config/protectedQueryKey';
import { queryStaleTimes } from '../config/queryStaleTimes';
import { useSubCategoryAdminAuth } from '../contexts/SubCategoryAdminAuthContext';
import { subcategoryAdminExternalConfigService } from '../services/subcategory-admin-external-config.service';
import { refetchIntervalWhenVisible } from '../utils/refetchWhenVisible';

export function useSubCategoryAdminExternalPendingCounts() {
  const { user } = useSubCategoryAdminAuth();
  const schoolId = user?.schoolId ?? '';
  const adminId = user?.id ?? '';
  const enabled = Boolean(schoolId && adminId);

  const linkPending = useQuery({
    queryKey: protectedQueryKey.subCategoryAdmin.externalLinkPendingCount(schoolId, adminId),
    queryFn: subcategoryAdminExternalConfigService.linkPendingCount,
    enabled,
    staleTime: queryStaleTimes.sensitive.notificationsUnread,
    refetchInterval: refetchIntervalWhenVisible(60_000),
  });

  const postPending = useQuery({
    queryKey: protectedQueryKey.subCategoryAdmin.externalPostPendingCount(schoolId, adminId),
    queryFn: subcategoryAdminExternalConfigService.postPendingCount,
    enabled,
    staleTime: queryStaleTimes.sensitive.notificationsUnread,
    refetchInterval: refetchIntervalWhenVisible(60_000),
  });

  const total = (linkPending.data?.pending ?? 0) + (postPending.data?.pending ?? 0);

  return { total, linkPending, postPending };
}