import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Query } from '@tanstack/react-query';

/** Public + non-sensitive reads only — never DMs, unread counts, or admin data. */
export function shouldPersistMobileQuery(query: Query): boolean {
  const key = query.queryKey;
  if (!Array.isArray(key) || key.length === 0) return false;
  const root = String(key[0]);

  if (root === 'public') return true;
  if (root === 'user' && key[1] === 'auth' && key[2] === 'schools') return true;

  return false;
}

export const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'sembuzz-query-cache-v1',
  throttleTime: 2_000,
});

export const mobilePersistOptions = {
  persister: asyncStoragePersister,
  /** Align with public feed TTL — see queryStaleTimes */
  maxAge: 24 * 60 * 60 * 1000,
  dehydrateOptions: {
    shouldDehydrateQuery: (query: Query) =>
      shouldPersistMobileQuery(query) && query.state.status === 'success',
  },
} as const;