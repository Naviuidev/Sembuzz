import type { QueryClient } from '@tanstack/react-query';

/** Remove user-scoped server state on logout / account switch (Phase 7.3). */
export function clearUserScopedQueryCaches(queryClient: QueryClient, userId?: string | null): void {
  void queryClient.removeQueries({ queryKey: ['user'] });
  if (userId) {
    void queryClient.removeQueries({ queryKey: ['user', 'messages'] });
  }
}

/** Public persisted cache — keep across guest sessions; bust on explicit refresh invalidations. */
export function invalidatePublicFeedCaches(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ['public', 'events'] });
  void queryClient.invalidateQueries({ queryKey: ['public', 'blogs'] });
}