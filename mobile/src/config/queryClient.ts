import { QueryClient } from '@tanstack/react-query';
import { queryStaleTimes } from './queryStaleTimes';

/**
 * Align with web defaults; migrate manual fetches to useQuery (see queryKeys.ts).
 * docs/performance/CACHING_ARCHITECTURE.md, MOBILE_OPTIMIZATION.md
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: queryStaleTimes.publicEventsFeed,
      gcTime: 30 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      networkMode: 'offlineFirst',
    },
  },
});