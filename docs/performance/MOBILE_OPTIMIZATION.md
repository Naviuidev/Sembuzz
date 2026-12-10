# React Native / Expo mobile optimization (Phase 7)

**SDK:** Expo ~55, React Native 0.83, TanStack Query v5, `expo-image`, AsyncStorage.

Related: [CACHING_ARCHITECTURE.md](./CACHING_ARCHITECTURE.md), [PUBLIC_WEB_OPTIMIZATION.md](./PUBLIC_WEB_OPTIMIZATION.md).

## 7.1 Application startup — partial

| Done | Detail |
|------|--------|
| Splash | Hidden when fonts load (`App.tsx`); no artificial delay |
| Auth | Token in AsyncStorage; `/user/auth/me` on cold start only when token exists |
| Prefs | Category prefs unblock home feed without waiting on remote subcategory sync |
| Push | `useRegisterPushToken` defers until main UI + `READY_FOR_PUSH_PERMISSION` |
| Query hydrate | `PersistQueryClientProvider` restores public cache before network |

**Measure:** `npm run build:ios` / `build:android` (EAS production), then time cold start — not Expo dev client alone.

## 7.2 Data fetching — partial

| Done | Detail |
|------|--------|
| Query defaults | `offlineFirst`, `refetchOnReconnect`, `staleTime` from `queryStaleTimes.ts` |
| Dedup / cache | TanStack Query for unread counts; home feed writes `approvedEventsQueryKey` |
| Logout | `clearUserScopedQueryCaches` in `AuthContext` |
| Messaging poll | 15s only while **Chat** tab focused; foreground refresh on app active |
| Focus refetch | Liked/Saved/Notifications avoid full-screen spinner when data already shown |

**Backlog:** Migrate `EventsScreen` manual state to `useInfiniteQuery`; axios single-flight refresh.

## 7.3 Persistent caching — done (public)

- `src/config/queryPersist.ts` — AsyncStorage persister, 24h max age
- Persists `public.*` and schools list only — **not** messages, unread, or admin data
- Tokens remain in AsyncStorage `user-token` (existing)
- Home feed lists stored via `queryClient.setQueryData` + dehydrate

## 7.4 Feed / lists — partial

| Done | Backlog |
|------|---------|
| `InshortsPagedFeed` uses `FlatList` + paging | `EventsScreen` → `useInfiniteQuery` (MOB-002) |
| Feed page size **50** | Calendar markers still bulk `limit: 500` |
| Tab `lazy: true` except Home | FlashList evaluation when list perf requires it |
| Ads load after first feed page | Search screen bulk fetch |

## 7.5 Images — partial

- `CachedImage` → `expo-image` with `memory-disk`, `recyclingKey`
- **Backlog:** thumbnail query param / CDN sizing on API; hero `priority` on first visible card

## 7.6 Navigation — partial

- Lazy tabs (Search, Apps, Chat, Settings, Universities)
- Stack screens unchanged; no full remount on back

## 7.7 Messaging / notifications — partial

- Unread poll scoped to Chat tab + AppState foreground
- **Backlog:** paginated message history audit in `DirectChatPanel` / group threads; WebSockets only if product requires & infra allows

## Verification

```bash
cd mobile && npm run typecheck
```

1. Cold start logged-in: home shows cached feed if offline after prior session.
2. Chat badge updates when opening Chat tab or returning app to foreground — not 15s polling on Home tab.
3. Logout clears `user` queries; public cache remains for guest browsing.