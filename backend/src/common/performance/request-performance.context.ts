import { AsyncLocalStorage } from 'async_hooks';

export type RequestPerformanceStore = {
  dbDurationMs: number;
  dbQueryCount: number;
};

export const requestPerformanceStorage = new AsyncLocalStorage<RequestPerformanceStore>();

export function createRequestPerformanceStore(): RequestPerformanceStore {
  return { dbDurationMs: 0, dbQueryCount: 0 };
}

/** Called from Prisma middleware when a query finishes inside an HTTP request. */
export function addPrismaQueryDuration(ms: number): void {
  const store = requestPerformanceStorage.getStore();
  if (!store || !Number.isFinite(ms) || ms < 0) return;
  store.dbDurationMs += ms;
  store.dbQueryCount += 1;
}

export function getRequestDbStats(): { dbDurationMs: number; dbQueryCount: number } {
  const store = requestPerformanceStorage.getStore();
  if (!store) return { dbDurationMs: 0, dbQueryCount: 0 };
  return {
    dbDurationMs: Math.round(store.dbDurationMs * 10) / 10,
    dbQueryCount: store.dbQueryCount,
  };
}