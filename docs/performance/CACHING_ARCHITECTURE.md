# Multi-tenant caching architecture (Phase 4)

Spec alias: [`CACHE_STRATEGY.md`](CACHE_STRATEGY.md)

**Target:** Hostinger KVM 1 — 1 vCPU, 4 GB RAM, **single PM2** `sembuzz-api`, **no Redis by default**.

**Principle:** Cache as close to the user as possible; keep the API process stateless aside from **small, bounded** in-memory caches where profiling showed heavy read aggregates (Phase 2.4–2.5).

---

## Layered model

```mermaid
flowchart TB
  subgraph clients [Clients]
    Web[Web SPA — TanStack Query]
    Mobile[Expo — TanStack Query]
  end
  subgraph edge [Edge — optional later]
    Nginx[nginx static + cache headers on uploads]
  end
  subgraph api [API — single Nest process]
    Handler[Controllers / services]
    Bounded[BoundedTtlCache — dashboards + MA overview only]
    Prisma[(MySQL via Prisma pool)]
  end
  Web --> Handler
  Mobile --> Handler
  Web --> Nginx
  Mobile --> Nginx
  Handler --> Bounded
  Bounded --> Prisma
  Handler --> Prisma
```

| Tier | What | Multi-tenant rule | Default TTL / size |
|------|------|-------------------|---------------------|
| **L0 — Browser / app memory** | TanStack Query | Query keys **must** include `schoolId`, user id, or feed mode | `staleTime` 30s global; overrides per surface (below) |
| **L1 — API in-process** | `BoundedTtlCache` | Keys include `schoolId` and/or **SMA scope hash** (SHA-256 of portal scope) | 30–45s TTL; 48–64 entries per cache instance |
| **L2 — Database** | MySQL buffer pool + indexes | Row-level tenancy via `schoolId` FKs | Not an app cache — Phase 3 indexing |

**Not in scope (default):** Redis, Memcached, CDN API caching, HTTP `Cache-Control` on authenticated JSON (sessions vary per user).

---

## When to cache where

| Data class | Web (TanStack) | Mobile (TanStack) | Backend in-memory |
|------------|----------------|-------------------|-------------------|
| Public approved events feed | Yes — `useInfiniteQuery` / list keys with `schoolId` | **Adopt Query** (today: manual fetch in `EventsScreen`) | No — DB + indexes |
| Public categories per school | Yes | Adopt Query | No |
| Admin dashboard **summary** counts | Yes — 60s `staleTime` | N/A | **Yes** — bounded 30s |
| Master Admin school **overview** | Yes — 45s | N/A | **Yes** — bounded 45s + invalidation |
| Messaging threads / unread | Yes — short `staleTime` + `refetchInterval` | Yes — Query (see `useMessagesUnreadCount`) | No |
| Auth / JWT / OTP | No | No | No |
| Writes (POST/PATCH/DELETE) | Invalidate related query keys | Same | Call invalidation registries on mutate |

**Add backend cache only if:** `LOG_HTTP_METRICS_SUMMARY=1` shows stable P95 on a **read-heavy aggregate** and the payload is **shared across users** within a tenant scope (dashboard totals, overview tree). Do **not** add process cache for per-user inbox rows.

---

## Multi-tenant query key convention

Use a **stable prefix** and append tenant dimensions (mirror on web and mobile):

```text
['public', 'events', 'approved', schoolId | 'all', …cursor/filter params]
['public', 'events', 'categories', schoolId]
['school-admin', 'dashboard', 'summary']          // JWT implies school
['master-admin', 'schools', schoolId, 'overview', actorScope?]
['user', 'notifications', 'unread-count']
['user', 'messages', 'unread', userId]
```

Factories live in:

- `web/src/config/queryKeys.ts`
- `mobile/src/config/queryKeys.ts`

**Rules**

1. Never use a global key for school-scoped data without `schoolId` (or `'all'` when explicitly platform-wide).
2. Master Admin **school master admin (SMA)** scoped data: include scope in the **API cache key** (server); web keys include `user?.sub` where the API response differs by assignment.
3. Prefer `invalidateQueries({ queryKey: ['public', 'events', 'approved'] })` (prefix) after mutations that affect all schools’ lists only when necessary — narrower keys reduce refetch blast radius.

---

## TanStack Query — recommended defaults (web + mobile)

Shared baseline (`queryClient.ts`): `staleTime: 30_000`, `gcTime: 5 * 60_000`, `refetchOnWindowFocus: false`, `retry: 1`.

| Surface | `staleTime` | Polling | Notes |
|---------|-------------|---------|-------|
| Admin dashboard summary | 60s | None | Aligns with backend 30s cache — client slightly longer is OK |
| MA school overview | 45s | None | Matches `MASTER_ADMIN_OVERVIEW_CACHE_MS` |
| Public feed pages | 30–60s | Avoid; pull-to-refresh / focus | Replace 15s blind refetch where possible |
| Messaging unread | 10–15s | 15s when tab/screen focused | Use `refetchInterval` + AppState/focus guards |
| Static reference (school list, feature flags) | 5–10 min | None | Invalidate on logout / school switch |

**Web:** Phase 4 does not remove existing `refetchInterval` hooks (WEB-004 backlog) — tighten with `document.visibilityState` / focus first.

**Mobile:** `QueryClientProvider` is mounted; **migrate hot paths** from `useEffect` + `useState` to `useQuery` / `useInfiniteQuery` using the same keys as web (`MOB-002` / `MOB-005`). Optional later: `@tanstack/react-query-persist-client` + AsyncStorage **only** for public feed — not default (disk + staleness complexity).

---

## Backend — bounded in-memory caches (existing)

Implementation: `backend/src/common/cache/bounded-ttl-cache.ts`

| Consumer | Env TTL | Env max entries | Invalidation |
|----------|---------|-----------------|--------------|
| `MasterAdminSchoolsService` overview | `MASTER_ADMIN_OVERVIEW_CACHE_MS` (45s) | `MASTER_ADMIN_OVERVIEW_CACHE_MAX` (64) | `invalidateSchoolOverviewCache(schoolId)` |
| `MasterAdminDashboardService` | `ADMIN_DASHBOARD_CACHE_MS` (30s) | `ADMIN_DASHBOARD_CACHE_MAX` (48) | `invalidateAdminDashboardCaches` |
| `SchoolAdminDashboardService` | same | same | per-school key delete |
| `AdsAdminDashboardService` | same | same | per-school key delete |

Registry pattern:

- `school-overview-cache.registry.ts` → overview + dashboard fan-out
- `admin-dashboard-cache.registry.ts` → registered invalidators on module init

**SMA scope keys:** `createHash('sha256').update(scopeJson).digest('hex').slice(0, 12)` appended to `schoolId` so two admins at the same school do not share forbidden overview slices.

### Memory budget (KVM 1)

Rough upper bound: **64 entries × ~4 caches × ~50 KB JSON ≈ 12 MB** worst case — acceptable on 4 GB if feed caches stay on clients. If `process.memoryUsage().heapUsed` grows after deploy, lower `*_CACHE_MAX` before adding Redis.

**Single-worker assumption:** In-process cache is **invalid** if you run PM2 cluster with multiple workers (stale entry on worker B after write on worker A). Stay at **one** API instance unless you introduce Redis or sticky sessions + accept stale dashboards.

---

## Invalidation matrix (writes → bust)

| Mutation area | Registry / client |
|---------------|-------------------|
| Categories, posts, blogs, social, pending users (school) | `invalidateSchoolOverviewCache(schoolId)` |
| Super-admin school update/delete | same |
| Developer-layer school patch | same |
| Dashboard-only writes | `invalidateAdminDashboardCaches({ schoolId })` |
| Public event approve / publish | Web/mobile: `['public', 'events', 'approved']` prefix invalidate |
| User notification read | `USER_NOTIFICATIONS_UNREAD_QUERY_KEY` |

Category / subcategory admin **dashboard stats** endpoints are **not** server-cached (cheap counts + JWT-bound); clients use 60s `staleTime` only.

---

## Phase 4.1 — Cache candidates evaluation

**Legend:** L0 = TanStack Query (web/mobile). L1 = `BoundedTtlCache` on API. **—** = do not add that tier unless slow-log proof.

| Candidate | API / source | Churn | L0 client | L1 server | Notes |
|-----------|--------------|-------|-----------|-----------|--------|
| **Public school information** | `GET /user/auth/schools` — `id, name, domain, image` | Low (super-admin CRUD) | **Yes** — `staleTime` **10 min** (`queryStaleTimes.publicSchools`) | **—** | Small scan (`isActive`); web already uses Query; mobile refetches manually — migrate to shared `queryKeys.public.schools`. |
| **School feature flags** | No full public feature matrix. **Effective flags:** `GET /events/school-filter-settings` (FILTERS + `filtersVisibility`); partial signal in school row | Low–medium (super-admin feature toggles) | **Yes** — **5 min** per `schoolId` / `guest` | **—** | Do not cache entire `school_feature` graph publicly. Invalidate `school-filter-settings` when super-admin updates school features or filters visibility. |
| **Category hierarchy** | `GET /events/categories?schoolId=` | Low (school-admin structure edits) | **Yes** — **5 min**; key `…categories,{schoolId}` | **—** | Nested **subcategories included** — one tree, one cache entry. |
| **Subcategory hierarchy** | *Same endpoint* (nested under categories) | Low | **Same as category** — do **not** add a second key family | **—** | Web currently duplicates fetch (`categories` vs `categories/content`) — consolidate to **one** `queryKeys.public.events.categories(schoolId)`. |
| **Public events** | `GET /events/approved` (cursor, filters, `schoolId`, dates) | **High** (publish/approve) | **Yes** — `useInfiniteQuery`, **60s** `staleTime`; invalidate `approvedRoot` after user mutations / optional admin publish | **—** | High cardinality of keys; composite indexes (3.2) are the server win. Mobile: manual fetch → Query (MOB-002). |
| **Published blogs** | `GET /events/published-blogs` (cursor) | Medium | **Yes** — **60s**; key includes `schoolId` + debounced search | **—** | Category sidebar on blogs page is derived from list — no separate hierarchy cache. |
| **Upcoming posts** | `GET /events/upcoming` (`date` or `from`/`to`, `schoolId`) | Medium | **Yes** — **2 min**; key `schoolId + date range` | **—** | Date-scoped payloads stay small; avoid caching “all dates” server-side. |
| **Public advertisements** | `GET /events/banner-ads`, `GET /events/sponsored-ads` (`schoolId` optional) | Medium (ads-admin schedules) | **Yes** — **2 min** on home feed | **—** | Time-window queries (`startAt`/`endAt`); shorten TTL if ad swaps must be near-real-time. Invalidate prefix on ads-admin write (future hook). |
| **External categories** | `GET /events/external-categories` (platform `externalCategory`, `isActive`) | Very low | **Yes** — **10 min**; global key (not tenant) | **—** | Optional L1 only if P95 hot and stable; list is tiny — client cache is enough. |
| **Public application configuration** | **Composite, not one endpoint:** filter-settings, `school-external-enabled`, client `VITE_*` / Expo env (build-time) | Low | **Yes** — 5–10 min per dynamic piece; env is **not** Query-cached | **—** | `school-external-enabled` is a count query — cache with filter-settings TTL. |
| **School overview aggregates** | `GET /master-admin/schools/:id/overview` (+ summary) | Medium (many admin writes) | **Yes** — **45s** (aligned with server) | **Already** — `BoundedTtlCache` 45s, SMA scope hash, `invalidateSchoolOverviewCache` | **Reference implementation** for L1 — do not duplicate for public reads. |

### Priority actions (no Redis)

1. **Mobile:** TanStack Query for schools, categories, filter-settings, feed (keys + `queryStaleTimes.ts`).
2. **Web:** Apply `queryStaleTimes` to schools / external-categories / filter-settings hooks; merge duplicate category query keys.
3. **Invalidation (client):** After school-admin category CRUD (when triggered from web admin), `invalidateQueries({ queryKey: ['public', 'events', 'categories', schoolId] })` — optional wiring; TTL alone is acceptable for public users.
4. **Do not** add L1 for public feed, blogs, or ads until `LOG_HTTP_METRICS_SUMMARY` shows those routes dominate P95 **after** client caching and indexes.

### Endpoint quick reference

| Candidate | HTTP |
|-----------|------|
| Schools | `GET /user/auth/schools` |
| Feature / filter UI | `GET /events/school-filter-settings` |
| Category + subcategory tree | `GET /events/categories?schoolId=` |
| Events | `GET /events/approved` |
| Blogs | `GET /events/published-blogs` |
| Upcoming | `GET /events/upcoming` |
| Ads | `GET /events/banner-ads`, `GET /events/sponsored-ads` |
| External categories | `GET /events/external-categories` |
| External pipeline flag | `GET /events/school-external-enabled?schoolId=` |
| Overview | `GET /master-admin/schools/:id/overview` |

Constants: `web|mobile/src/config/queryStaleTimes.ts`, `queryKeys.ts`.

---

## Phase 4.2 — Cache isolation

Protected data must **never** be stored or retrieved under a key that omits tenant, identity, or permission scope. **Authorization runs before cache** on the server (guard + `assertSchoolScope` / JWT-derived ids, then `BoundedTtlCache.get`).

### Namespace rules

| Prefix | Use | Must not contain |
|--------|-----|------------------|
| `public.*` | Unauthenticated or identical-for-all-guests responses; tenant slice via `schoolId` in key | JWT-only fields, draft/pending admin rows, cross-school aggregates |
| `user.*` | Logged-in student/app user (include `user.id`) | Other users’ inboxes or school-admin metrics |
| `master-admin.*` | MA portal (include `actorSub` + `role` when response varies by SMA scope) | School-admin-only endpoints |
| `school-admin.*` | School admin (`schoolId` + `adminId`) | Platform MA totals |
| `category-admin.*` / `subcategory-admin.*` | Include `user.id` + `schoolId` where stats are assignment-bound | Other schools’ data |

**Do not** reuse platform MA overview cache entries for school master admins — server keys use `schoolId:platform` vs `schoolId:sma:{scopeHash}`; client keys use `protectedQueryKey.masterAdmin.schoolOverview(…, actorSub, actorRole)`.

### Dimensions to include in keys

| Dimension | Server (`BoundedTtlCache`) | Client (TanStack) |
|-----------|---------------------------|-------------------|
| School ID | Required for school-scoped admin summaries | Required on school/public tenant data |
| Platform identity / user ID | `principalId` (e.g. ads admin id) when counts are per-admin | `user.sub` / `user.id` on protected queries |
| Role | MA `cacheKey(actor)` (`platform` vs `sma`) | `user.role` on MA overview |
| Portal | `portal` segment in `buildProtectedServerCacheKey` | First segment of query key (`school-admin`, …) |
| Permission scope | SMA: hash of `allowedCategoryIds`, `allowedSubCategoryIds`, portal sections | Same actor dimensions on MA client keys |
| Category / subcategory scope | Baked into SMA server hash + filtered queries | Category-admin keys include `user.id`; subcategory stats scoped by JWT on API |
| Request filters / pagination | **Do not** cache unbounded filter combos on L1; public feed uses L0 with cursor in key | Include `cursor`, `limit`, date filters, `subCategoryIds` in `public.events.approved` keys |
| Feature flags | Public filter UI only via dedicated keys — not full `school_feature` under `public` | `school-filter-settings` per `schoolId` / `guest` |

### Server pattern (required order)

1. Route `@UseGuards(...)` validates JWT and role.
2. Service asserts scope (`assertSchoolScope`, JWT `schoolId` / `sub` only from `req.user`).
3. Build cache key from **authorized** scope (`protected-cache-key.util.ts` or `overviewCacheKey`).
4. `cache.get` → miss → query → `cache.set`.

| Service | Auth before cache | Key shape |
|---------|-------------------|-----------|
| `getOverview` / `getOverviewSummary` | `assertSchoolScope` then cache | `{schoolId}:platform` or `{schoolId}:sma:{hash}` |
| `MasterAdminDashboardService.getSummary` | `MasterAdminGuard`; key from `actor` | `summary:ma:platform` / `summary:ma:sma:{hash}` |
| `SchoolAdminDashboardService.getSummary` | `SchoolAdminGuard`; `schoolId` from JWT only | `school-admin:dashboard-summary:school:{id}` |
| `AdsAdminDashboardService.getSummary` | `AdsAdminGuard`; `adsAdminId` from JWT | `ads:{adsAdminId}:{schoolId}` |

### Client helpers

- `web/src/config/protectedQueryKey.ts` — portal dashboards + MA school overview.
- `web/src/config/queryKeys.ts` — `public.*` only for non-sensitive feeds.

### Anti-patterns (fixed in 4.2)

- ~~`['school-admin', 'dashboard', 'summary']` without `schoolId`~~ → includes `schoolId` + `adminId`.
- ~~`['subcategory-admin', 'dashboard', 'stats']` without identity~~ → includes `schoolId` + `adminId`.
- ~~MA overview client key without actor~~ → includes `actorSub` + `actorRole`.

On portal logout, stale entries are harmless if keys include tenant + principal; optional: `queryClient.removeQueries({ queryKey: ['school-admin'] })` on logout.

---

## Phase 4.3 — Cache invalidation & auth freshness

### Server (L1) — `invalidateSchoolScopedServerCaches(schoolId)`

Fans out to MA overview + admin dashboard bounded caches (existing registry). **Call after successful school-scoped writes.**

| Trigger | Wired in (examples) |
|---------|---------------------|
| Event publish / approve / delete | Category-admin events; school-admin posts; subcategory create; cron `ScheduledPublishService` |
| Blog publish | MA blogs (existing); extend subcategory blogs as needed |
| Category tree | School-admin categories (existing) |
| Feature / school update | Super-admin `schools.service` create/update/delete |
| Ads CRUD | Ads-admin banner + sponsored services |
| Student approval | School-admin `pending-users` (existing) |
| External pipeline approve/reject/ban | School-admin external-pipeline |
| SMA portal permissions | Developer-layer `updatePortalAccess` (existing) |

Public JSON is **not** server-cached — no L1 bust needed for `GET /events/approved`.

### Client (L0) — `web/src/config/cacheInvalidation.ts`

| Helper | Use |
|--------|-----|
| `invalidatePublicSchoolContent(qc, schoolId)` | After category/event/blog/ad changes affecting feeds |
| `invalidateSchoolAdminPortalCaches(qc, schoolId, adminId)` | School-admin dashboard + public |
| `invalidateMasterAdminSchoolCaches(qc, schoolId, actorSub, role)` | MA school detail + dashboards |
| `clearPortalQueryCaches(qc, portalPrefix)` | Optional on logout |

Wire on mutation `onSuccess` (e.g. `SchoolAdminCategories` → `bustPublicCaches`).

### Auth — stale JWT vs cached data

| Portal | Token TTL | Request-time enforcement (4.3) |
|--------|-----------|--------------------------------|
| App user | 7d | `UserGuard` → DB check: not `banned` / `pending_approval` |
| School admin | 24h | `SchoolAdminGuard` → `isActive` admin + active school |
| Master admin / SMA | 24h | `MasterAdminGuard` → SMA payload **hydrated from DB** (portal sections + category scope) |
| Others | 24h | JWT verify only; use `getMe` on portal load |

**Bans / deactivation:** take effect on the **next API call**, not when JWT expires. Client caches may still show old **public** data until TTL — use targeted `invalidatePublicSchoolContent` on admin mutations.

**SMA permission changes:** effective immediately on API (hydrated guard); client should call `getMe` after permission edits or rely on invalidation + refetch of protected keys.

`CommonAuthModule` (global) provides `JwtPrincipalEnrichmentService`.

---

## Phase 4.4 — Suggested initial cache durations

Starting points only — adjust with `LOG_HTTP_METRICS_SUMMARY` and user expectations. Constants: `web|mobile/src/config/queryStaleTimes.ts` (`QUERY_STALE_RANGES_MS` documents bands).

| Data class | Suggested range | Initial value (L0 `staleTime`) | Server L1 (env) |
|------------|-----------------|--------------------------------|-----------------|
| Public categories | 5–15 min | **10 min** (`categoryTree`) | — |
| Public school metadata | 5–15 min | **10 min** (`publicSchools`, `schoolFilterSettings`) | — |
| Public event feeds | 30–60 s | **45 s** (`publicEventsFeed`; global `queryClient` default) | — |
| Public blogs | 1–5 min | **3 min** (`publishedBlogs`) | — |
| Dashboard aggregates | 15–60 s | **30 s** client (`adminDashboard`); **45 s** MA overview | `ADMIN_DASHBOARD_CACHE_MS=30000`, `MASTER_ADMIN_OVERVIEW_CACHE_MS=45000` |
| Public advertisements | 30–60 s | **45 s** (`bannerAds`, `sponsoredAds`) | — |

### Do not long-cache (without §4.3 invalidation)

| Data | Policy |
|------|--------|
| Permissions / SMA scope | DB-hydrated on each request; **no** multi-minute client cache of `getMe` for auth decisions |
| Authentication | JWT verify + enrichment; `queryStaleTimes.sensitive.authProfile = 0` |
| Unread counts | `sensitive.messagingUnread` / `notificationsUnread` **10 s** + `refetchInterval` |
| Other sensitive user data | Default `staleTime` from feed constants only where data is already public |

### Bounded memory

| Layer | Mechanism |
|-------|-----------|
| Server L1 | `BoundedTtlCache` — max entries (`ADMIN_DASHBOARD_CACHE_MAX` default **48**, overview **64**); LRU eviction at cap |
| Client L0 | TanStack `gcTime` **5 min** (default); no unbounded Map caches in API process |
| Heap guardrail | `CACHE_POLICY.estimatedHeapBudgetBytes` (~12 MB) — lower `*_CACHE_MAX` if heap grows |

Tune server TTL only within **15–60 s** for dashboards unless profiling shows safe headroom.

---

## Measurement gates (before expanding cache)

| Signal | Action |
|--------|--------|
| P95 dashboard &lt; 300ms sustained | Do **not** add new server caches |
| P95 overview &gt; 1s with cache hit rate low | Check invalidation churn or TTL too short |
| Pool / DB saturation from polling | Reduce `refetchInterval`; add focus guards |
| Mobile duplicate feed fetches on tab switch | Migrate feed to `useInfiniteQuery` with shared key |

---

## Redis — when (not now)

Consider Redis **only** if:

- PM2 **multi-instance** horizontal scaling is required, **or**
- You need cross-process pub/sub invalidation, **or**
- Session/query cache &gt; ~50 MB cannot fit in one Node heap

Until then: TanStack Query on clients + bounded TTL on server + MySQL indexes.

---

## Phase 4 implementation checklist

| Item | Status |
|------|--------|
| Architecture doc (this file) | Done |
| Shared `queryKeys.ts` + `queryStaleTimes.ts` (web + mobile) | Done |
| Phase 4.1 candidate matrix | Done (§4.1) |
| Phase 4.2 isolation rules + key fixes | Done (§4.2) |
| Phase 4.3 invalidation + auth hydration | Done (§4.3) |
| Phase 4.4 initial durations (`queryStaleTimes`) | Done (§4.4) |
| Mobile `useMessagesUnreadCount` → TanStack Query | Done (reference pattern) |
| Apply 4.1 `staleTime` + Query migration on mobile feed/metadata | Backlog |
| `EventsScreen` → `useInfiniteQuery` | Backlog (MOB-002) |
| Lift duplicate admin sidebar queries (WEB-007) | Backlog |
| nginx cache headers for `/uploads` | Backlog (MED-001) |

---

## Related docs

- `BACKEND_OPTIMIZATION.md` — Phases 2.4–2.5 dashboard/overview caches
- `ADMIN_PORTAL_OPTIMIZATION.md` — Phase 5 admin portal splitting, layout queries, loading UX
- `PUBLIC_WEB_OPTIMIZATION.md` — Phase 6 public SPA load, feed, Web Vitals
- `MOBILE_OPTIMIZATION.md` — Phase 7 Expo startup, TanStack persist, feeds, messaging
- `MEDIA_OPTIMIZATION.md` — Phase 8 Sharp WebP variants, nginx/CDN, backfill script
- `VPS_NGINX_PM2_OPTIMIZATION.md` — Phase 9 nginx, PM2, VPS/MySQL, latency measurement
- `SECURITY_REGRESSION_VALIDATION.md` — Phase 10 multi-tenant security & regression matrix
- `DATABASE_OPTIMIZATION.md` — Phase 3 (DB, not app cache)
- `PERFORMANCE_AUDIT.md` — WEB-004, MOB-001–005, CACHE-001