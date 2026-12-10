import { QueryClient } from '@tanstack/react-query';

/**
 * L0 defaults (Phase 4.4): public feeds use queryStaleTimes in hooks.
 * Sensitive: queryStaleTimes.sensitive — never multi-minute staleTime on unread/auth.
 */
import { queryStaleTimes } from './queryStaleTimes';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: queryStaleTimes.publicEventsFeed,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});