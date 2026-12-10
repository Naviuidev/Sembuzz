# SemBuzz — Performance Audit (Phase 1)

**Status:** Phase 1 audit **complete** (static analysis + local build artifacts).  
**Date:** 2026-12-08 (updated after partial remediation)  
**Scope:** `backend/`, `web/`, `mobile/`, `docs/`  
**Constraints:** No production load tests, no fabricated endpoint timings, no live VPS profiling in this pass.

---

## Phase 1 deliverables (per program spec)

| # | Deliverable | Location in this document |
|---|-------------|----------------------------|
| 1 | Current architecture findings | [Environment](#environment-production-target), [Role-specific notes](#role-specific-notes) |
| 2 | Top 10 verified bottlenecks | [Top 10 verified bottlenecks](#top-10-verified-performance-bottlenecks) |
| 3 | Affected files and functions | [Findings index](#findings-index-by-severity), [Complete findings register](#complete-findings-register) |
| 4 | Existing caching and data-fetching | [Caching and data-fetching inventory](#caching-and-data-fetching-inventory) |
| 5 | Database query problems | Backend findings API-002, API-003, API-005, API-N1-001 |
| 6 | Web bundle and route loading | WEB-001, WEB-009 |
| 7 | Mobile startup and feed loading | MOB-001–MOB-005, MOB-006 |
| 8 | Recommended implementation sequence | [Recommended implementation sequence](#recommended-implementation-sequence-maps-to-your-phases) |
| 9 | Risks and backward compatibility | [Risks and compatibility](#risks-and-backward-compatibility) |
| 10 | Baseline measurement plan | [Baseline measurement plan](#baseline-measurement-plan) |

**Remediation note:** Some P0/P1 items were implemented **after** the initial audit pass (see [Implementation log](#implementation-log-2026-12-08)). Open findings remain **Open** in the register until closed.

---

## Executive summary

SemBuzz is a **single-VPS, monolithic NestJS + SPA + Expo** deployment (Boston VPS; India-primary audience adds **network latency** as a first-class factor — see NET-001).

### Highest-impact verified issues (original audit)

| Priority | Issue | Remediation |
|----------|--------|-------------|
| **P0** | Web admin portals in initial JS bundle (~2.16 MB single chunk) | **Remediated** — lazy portal routes; ~**505 KB** main chunk (local build) |
| **P0** | `/events/approved` redundant counts + up to 500 rows | **Remediated** — counts removed; default **100** + cursor; clients updated |
| **P1** | Master Admin school overview heavy aggregation | **Done (2.4)** — shared aggregates, `count`/`groupBy`, scope-safe cache keys, invalidation registry |
| **P1** | Aggressive client polling (3–15s messaging, 15s public) | **Open** — 33+ `refetchInterval` sites in `web/` |
| **P1** | Mobile manual fetching + no image disk cache | **Partial** — Query provider, feed pagination, `expo-image` on feed heroes |
| **P1** | No structured slow-request logs | **Remediated** — correlation ID + performance interceptor |
| **P2** | Uploads via NestJS; no image variants; missing composite DB index | **Open** (suspected index until `EXPLAIN`) |

### Still drives load and latency (open work)

1. **WEB-004** — polling multiplies API QPS per active tab.  
2. **WEB-007 / WEB-009** — duplicate layout queries; public marketing pages still eagerly imported in `App.tsx`.  
3. **API-003** — most admin `findMany` lists lack server pagination.  
4. **CACHE-001** — ~~overview TTL cache without invalidation hooks~~ **Remediated (2.4)** — `invalidateSchoolOverviewCache` registry.  
5. **NET-001** — Boston ↔ India RTT not separable from server time without RUM/TTFB breakdown.

Recommended order for remaining work: **polling + visibility** → **cache invalidation** → **validated DB index** → **admin table pagination** → **nginx public uploads** → **mobile Query on all feeds**.

---

## Top 10 verified performance bottlenecks

| Rank | ID | Layer | Summary |
|------|-----|-------|---------|
| 1 | WEB-001 | Web | (Was) monolithic bundle; admin portals now lazy-loaded |
| 2 | API-001 | Backend | (Was) large `/events/approved` payload; now paginated |
| 3 | WEB-004 | Web | Polling every 3–15s on feeds and chat |
| 4 | API-002 | Backend | Master Admin `getOverview()` deep aggregation |
| 5 | MOB-002 | Mobile | `EventsScreen.tsx` (~4,667 LOC) duplicate loaders |
| 6 | API-003 | Backend | Unpaginated admin list endpoints |
| 7 | MED-001 | Infra | Media served through Node on 1 vCPU |
| 8 | WEB-005 | Web | `PublicEvents.tsx` (~4,288 LOC) large render surface |
| 9 | API-004 | Backend | `await sendMail` on provisioning HTTP paths |
| 10 | NET-001 | Infra | Geographic latency India → Boston VPS |

---

## Caching and data-fetching inventory

**Architecture (Phase 4):** [`CACHING_ARCHITECTURE.md`](./CACHING_ARCHITECTURE.md) — layered L0 client / L1 bounded server cache, multi-tenant query keys, no Redis default.

| Layer | Mechanism | Scope | Notes |
|-------|-----------|-------|-------|
| Web | TanStack Query (`web/src/config/queryClient.ts`) | Global | `staleTime: 30s`; keys in `web/src/config/queryKeys.ts`; many hooks override with `refetchInterval` |
| Web | Auth contexts (`*AuthContext.tsx`) | Per portal | JWT in storage; guards on routes |
| Backend | `BoundedTtlCache` | MA overview + admin dashboard summaries | Registry invalidation; env TTL/max — `cache-policy.ts` |
| Mobile | TanStack Query (`mobile/src/config/queryClient.ts`) | App root | `queryKeys.ts`; **`useMessagesUnreadCount` uses Query**; **EventsScreen still manual fetch** |
| Mobile | AsyncStorage | Prefs, welcome flag | Not used for public feed persistence (MOB-005 backlog) |
| Backend | None (Redis) | — | Not introduced per restrictions |

**Repeated cross-layout fetches (verified pattern):** Admin sidebars (`SchoolAdminSidebar`, `SubCategoryAdminSidebar`, `ExternalAdminSidebar`, `AdminActionNotificationsBell`) each run **independent** `useQuery` + `refetchInterval: 60_000` for pending counts — not lifted to layout-level shared keys (WEB-007). School filter settings on mobile/web fetched per screen (`getSchoolFilterSettings` in `EventsScreen` / `PublicEvents`).

---

## Risks and backward compatibility

| Risk | Mitigation |
|------|------------|
| Pagination changes break old mobile | Optional query params; default `limit=100` ≤ former effective load for first paint |
| Overview cache serves stale permissions | Short TTL; must add invalidation on permission/category mutations (CACHE-001) |
| Lazy routes break deep links | Same route paths; `Suspense` fallback only |
| Index migration write cost | Additive `@@index` only after `EXPLAIN` on staging copy |
| Reducing chat polling | UX tradeoff; use visibility/focus guards first, not removal |

---

## Baseline measurement plan

| Metric | Tool | When | Environment |
|--------|------|------|----------------|
| JS chunk sizes | `cd web && npm run build` | Before/after each web change | Local |
| API server duration | `LOG_REQUEST_TIMING=1`, `SLOW_REQUEST_MS` | After backend deploy | VPS staging or prod (read-only log tail) |
| TTFB vs app time | `curl -w` + interceptor `durationMs` | Same request | Compare network vs Nest |
| MySQL plans | `EXPLAIN` approved-events query | Before index migration | Staging DB snapshot |
| CWV (LCP/INP/CLS) | Lighthouse / CrUX | Phase 6 | Production URL lab run |
| Mobile startup | Xcode Instruments / Android Profiler | Phase 7 | **Release** build only |
| Load test | k6 autocannon | Phase 11 | **Staging only**, capped concurrency |

Do not record numeric “% improvement” in this doc until before/after from the same tool and environment exist.

---

## Methodology

| Activity | Done | Notes |
|----------|------|--------|
| Entry points (`main.ts`, `App.tsx`, `mobile/index.ts`) | Yes | |
| Prisma schema index review | Yes | Pattern-based; **EXPLAIN not run** on production DB |
| Grep for `findMany`, `refetchInterval`, `take:` | Yes | |
| Local `npm run build` (web) | Yes (prior session) | `index-*.js` ~2,158 KB, CSS ~499 KB |
| Production PM2/nginx profiling | **No** | Requires VPS access + safe staging |
| Lighthouse / Web Vitals | **No** | Phase 6 |

**Verified** = direct evidence in repo or reproducible local build artifact.  
**Suspected** = logical inference; confirm with `pm2 logs`, MySQL `EXPLAIN`, or Chrome Performance tab.

---

## Environment (production target)

| Resource | Value |
|----------|--------|
| VPS | Hostinger KVM 1 — 1 vCPU, 4 GB RAM |
| API | PM2 `sembuzz-api`, port 3000 |
| Web | `web/dist` via nginx |
| DB | MySQL via Prisma |
| Docs | `DEPLOY_QUICK.md` |

Connection pool: single `PrismaService` per PM2 process; set `connection_limit` on `DATABASE_URL` (see `DATABASE_OPTIMIZATION.md` §3.3). Boot warns if production URL omits limit or exceeds 8.

---

## Findings index (by severity)

**Legend:** *Remediation* = Open | Partial | Done (code in repo, may not be deployed).

| ID | Sev | Evidence | Remediation | Title |
|----|-----|----------|-------------|--------|
| WEB-001 | **P0** | Verified | **Done** | Admin portals not in initial bundle (lazy `*Routes.tsx`) |
| API-001 | **P0** | Verified | **Done** | `/events/approved` payload + redundant counts |
| API-002 | **P1** | Verified | **Partial** | Master Admin school overview aggregation |
| API-003 | **P1** | Verified | **Partial** | Unpaginated admin lists (`listPosts` capped at 500 only) |
| WEB-002 | **P1** | Verified | **Done** | QueryClient defaults |
| WEB-003 | **P1** | Verified | **Done** | Axios response logging in production |
| WEB-004 | **P1** | Verified | **Open** | Aggressive `refetchInterval` (33 hooks) |
| MOB-001 | **P1** | Verified | **Partial** | TanStack Query (provider only) |
| MOB-002 | **P1** | Verified | **Partial** | `EventsScreen` manual fetch + duplication |
| OPS-001 | **P1** | Verified | **Done** | Structured slow-request logging |
| CACHE-001 | **P1** | Verified | **Closed** | Overview TTL cache + invalidation registry (2.4) |
| WEB-007 | **P1** | Suspected | **Open** | Duplicate sidebar / layout queries |
| API-004 | **P2** | Verified | **Open** | Blocking SMTP on write paths |
| API-005 | **P2** | Verified | **Partial** | `events` feed composites + EXPLAIN script; staging re-check at scale |
| API-N1-001 | **P2** | Verified | **Partial** | Direct-chat + subcategory-admin batching (see DATABASE_OPTIMIZATION.md) |
| MED-001 | **P2** | Verified | **Open** | Uploads through NestJS |
| WEB-005 | **P2** | Verified | **Open** | `PublicEvents.tsx` monolith |
| WEB-009 | **P2** | Verified | **Open** | Public pages eager in `App.tsx` |
| MOB-003 | **P2** | Verified | **Partial** | Feed heroes use `expo-image`; rest use RN `Image` |
| MOB-005 | **P2** | Verified | **Open** | No persistent public feed cache |
| MOB-006 | **P2** | Verified | **Open** | Startup blocks on fonts + auth + welcome |
| NET-001 | **P2** | Verified | **Open** | India users ↔ Boston VPS latency |
| DB-001 | **P2** | Verified | **Ops** | Junction table migration gap (incident-driven) |
| DB-002 | **P2** | Verified | **Done** | Prisma pool sizing + lifecycle audit (3.3; `connection_limit=3` documented) |
| CACHE-002 | **P2** | Verified | **Partial** | Phase 4 cache architecture doc + mobile Query key pattern; feed migration backlog |
| WEB-006 | **P3** | Verified | **Done** | Chunk warning limit + manualChunks |
| WEB-008 | **P3** | Suspected | **Open** | Broad `invalidateQueries` (70+ call sites) |
| OPS-003 | **P3** | Verified | **Done** | In-process P50/P95/P99 + slowest-by-P95 summary (`LOG_HTTP_METRICS_SUMMARY=1`) |
| API-006 | **P3** | Verified | **Partial** | Debug log on `/events/approved` gated by env |

---

## Backend API (`backend/`)

### API-001 — Public approved events: large payload + redundant DB work (P0, **Verified** — **Remediated**)

| Field | Detail |
|-------|--------|
| **Layer** | Backend |
| **Path** | `backend/src/events-public.controller.ts` — `findApproved()` |
| **Root cause** | (Historical) Extra `count()` queries + `findMany` up to 500 rows per request. |
| **Measurement** | Code inspection; post-fix: `DEFAULT_LIMIT = 100`, cursor params, no `count()` in hot path. |
| **Solution** | Implemented: `limit`, `cursorUpdatedAt`, `cursorId`; optional `LOG_EVENTS_APPROVED=1`. |
| **Risk** | Low — additive query params |
| **Expected** | Smaller first-page JSON; less DB work per homepage load |
| **Testing** | Public feed infinite/load-more; mobile `getApprovedEvents`; filter + date modes |

### API-002 — Master Admin school overview aggregation (P1, **Verified**)

| Field | Detail |
|-------|--------|
| **Layer** | Backend |
| **Path** | `backend/src/modules/master-admin/schools/schools.service.ts` — `getOverview()` |
| **Root cause** | After recent hardening, still: full category tree with nested admins (up to 3 query strategies), `clubGroupChat.findMany` (all rows), `groupBy` on events, 12+ `Promise.all` branches. |
| **Measurement** | Production 500s reported when schema incomplete; latency suspected on large schools. |
| **Solution** | Split overview into **summary** (counts + features) vs **lazy** category tree; cache summary 15–60s keyed by `schoolId` + role scope; use `_count` on relations where tree not needed. |
| **Risk** | Medium — cache must respect school_master_admin scope |
| **Testing** | Platform vs school master admin; invalidate on category/feature mutations |

### API-003 — Unpaginated admin list endpoints (P1, **Verified**)

| Field | Detail |
|-------|--------|
| **Layer** | Backend |
| **Examples** | `master-admin/schools/:id/posts` → `listPosts()` **no `take`**; `listUsers` `take: 1000`; many `school-admin/*` `findMany` without limits |
| **Root cause** | Admin tables load entire collections into memory and JSON. |
| **Solution** | Add `page`/`pageSize` (max 100) — optional params with safe defaults; document in OpenAPI/comments. |
| **Risk** | Medium — web tables must adopt server pagination |
| **Testing** | Master admin school posts tab, school admin students |

### API-004 — Synchronous email on request thread (P2, **Verified**)

| Field | Detail |
|-------|--------|
| **Layer** | Backend |
| **Paths** | e.g. `developer-layer` provision, `super-admin/schools` create, category admin create — `await emailService.*` |
| **Root cause** | SMTP RTT blocks HTTP response. |
| **Solution** | Fire-and-forget with internal retry queue **or** `setImmediate` + structured failure log (preserve “email sent” semantics in UI via async job status if needed). |
| **Risk** | Medium — delivery guarantees |
| **Testing** | Provisioning flows, failure SMTP |

### API-005 — Event feed index for `ORDER BY updatedAt` (P2, **Suspected**)

| Field | Detail |
|-------|--------|
| **Layer** | Database |
| **Schema** | `Event` has `@@index([schoolId])`, `@@index([status])`, not **composite** `(schoolId, status, updatedAt)` |
| **Root cause** | Full scans or filesort on large `events` table when filtering approved + sorting. |
| **Solution** | Run `EXPLAIN` on production-like data; additive migration if justified. |
| **Risk** | Low–medium (write amplification) |
| **Testing** | Migration on staging; compare `EXPLAIN` before/after |

### OPS-001 — Request performance monitoring (P1, **Verified** — **Remediated**)

| Field | Detail |
|-------|--------|
| **Layer** | Backend |
| **Path** | `backend/src/common/interceptors/http-performance.interceptor.ts`, `correlation-id.middleware.ts`, `app.module.ts` |
| **Root cause** | (Historical) No structured duration logs. |
| **Measurement** | Logs when `durationMs >= SLOW_REQUEST_MS` or `LOG_REQUEST_TIMING=1`. |
| **Solution** | Implemented per-request JSON logs with correlation ID. |
| **Risk** | Low |
| **Testing** | Hit slow overview; verify log line |

### OPS-003 — P50/P95/P99 aggregation (P3, **Verified** — **Open**)

| Field | Detail |
|-------|--------|
| **Layer** | Backend / Ops |
| **Path** | `HttpPerformanceInterceptor` |
| **Root cause** | Logs are per-request; no in-process histogram or external metrics sink. |
| **Measurement** | N/A in repo |
| **Solution** | Log shipping + dashboards, or lightweight rolling histogram in process (bounded memory). |
| **Risk** | Low |
| **Testing** | Compare manual log sampling vs dashboard percentiles |

### CACHE-001 — Overview cache invalidation (P1, **Verified** — **Closed**)

| Field | Detail |
|-------|--------|
| **Layer** | Backend |
| **Path** | `backend/src/modules/master-admin/schools/schools.service.ts` — `BoundedTtlCache` for overview |
| **Root cause** | Cache entries expire by TTL only; no `invalidate` on category/feature/student mutations. |
| **Measurement** | `grep invalidateOverview` — no matches |
| **Solution** | Call cache delete from write services affecting school structure (categories, features, posts). |
| **Risk** | Medium — must not skip auth when serving cache |
| **Expected** | Safe to keep TTL at 45s+ with correct invalidation |
| **Testing** | Change category → overview reflects within one request |

### NET-001 — Geographic network latency (P2, **Verified** — **Open**)

| Field | Detail |
|-------|--------|
| **Layer** | Infrastructure |
| **Path** | Production: Boston VPS; users primarily India |
| **Root cause** | RTT + TLS dominate TTFB independent of Nest optimization. |
| **Measurement** | Not captured in repo; compare `curl -w time_connect/time_starttransfer` from IN vs `durationMs` in API logs. |
| **Solution** | CDN for static/media; optional region migration (business decision); do not misattribute to MySQL. |
| **Risk** | N/A |
| **Testing** | Split network vs server timing on staging |

### API-N1-001 — Per-row async queries in loops (P2, **Verified** — **Open**)

| Field | Detail |
|-------|--------|
| **Layer** | Backend |
| **Path** | e.g. `user-direct-chats.service.ts` (`rows.map(async`), `user-student-chat-groups.service.ts`, `category-admin/subcategory-admins.service.ts` |
| **Root cause** | N parallel queries per list item instead of batched `in` query. |
| **Measurement** | Code inspection |
| **Solution** | Batch IDs; single `findMany` with `where: { id: { in: [...] } }`; map in memory. |
| **Risk** | Medium |
| **Testing** | Inbox load with many conversations; query count in Prisma log |

### API-006 — Debug logging on hot public path (P2, **Verified**)

| Field | Detail |
|-------|--------|
| **Path** | `events-public.controller.ts` — `console.log` per `/events/approved` |
| **Solution** | Gate behind `LOG_LEVEL=debug` or remove |

### DB-001 — Migration / schema drift (P2, **Verified** on prod incidents)

| Field | Detail |
|-------|--------|
| **Path** | `category_admin_categories`, `sub_category_admin_sub_categories`; migration `20261130110000_*` |
| **Root cause** | Legacy SQL not in Prisma migrate history on some servers. |
| **Solution** | `prisma migrate deploy`; recovery doc already added |

### API-007 — Master Admin dashboard (P3, **Verified** — relatively healthy)

| Field | Detail |
|-------|--------|
| **Path** | `master-admin-dashboard.service.ts` |
| **Note** | Uses `count()` and `take: 8` schools — good pattern to replicate elsewhere |

---

## Web (`web/`)

### WEB-001 — Monolithic bundle / admin code splitting (P0, **Verified** — **Remediated**)

| Field | Detail |
|-------|--------|
| **Layer** | Web |
| **Path** | `web/src/App.tsx`; `web/src/routes/*Routes.tsx` |
| **Root cause** | (Historical) All admin portals statically imported. |
| **Measurement** | Before: ~2,158 KB main chunk; after: ~**505 KB** `index-*.js` + lazy portal chunks (local `npm run build`). |
| **Solution** | `React.lazy` for seven portal route modules; `manualChunks` in `vite.config.ts`. |
| **Risk** | Low |
| **Expected** | Faster first load on `/` and public routes |
| **Testing** | Build output; login smoke per portal |

### WEB-009 — Public routes still eager in entry (P2, **Verified** — **Open**)

| Field | Detail |
|-------|--------|
| **Layer** | Web |
| **Path** | `web/src/App.tsx` — static imports: `PublicEvents`, `Home`, `PublicBlogs`, universities, account pages, etc. (~20 lines) |
| **Root cause** | Homepage and `/events` still pull large page modules into main or shared chunks. |
| **Measurement** | `App.tsx` ~36 import lines; `PublicEvents.tsx` ~4,288 LOC. |
| **Solution** | `React.lazy` public route groups (no UI change); keep SEO-critical paths tested. |
| **Risk** | Low–medium — brief Suspense on navigation |
| **Expected** | Further main-chunk reduction below ~505 KB |
| **Testing** | Lighthouse on `/`; deep links to blogs/universities |

### WEB-002 — TanStack Query defaults (P1, **Verified**)

| Field | Detail |
|-------|--------|
| **Path** | `web/src/App.tsx` — `new QueryClient()` with no `defaultOptions` |
| **Root cause** | `staleTime: 0`, aggressive refetch on mount/focus across hundreds of hooks |
| **Solution** | Central `queryClient` config: e.g. `staleTime: 30_000`, `gcTime: 5 * 60_000`, `refetchOnWindowFocus: false` for admin; per-query overrides for messaging |
| **Risk** | Low — tune per domain |
| **Testing** | Network tab on dashboard navigation |

### WEB-003 — Production axios logging (P1, **Verified**)

| Field | Detail |
|-------|--------|
| **Path** | `web/src/config/api.ts` — response interceptor `console.log` every request |
| **Root cause** | Main-thread cost + noise; dev-only pattern in prod build |
| **Solution** | `import.meta.env.DEV` guard |

### WEB-004 — Polling intervals (P1, **Verified**)

| Layer | Paths | Interval |
|-------|-------|----------|
| Public | `PublicEvents.tsx`, `PublicBlogs.tsx`, `EventsStudentShell.tsx` | 15s |
| Messaging | `DirectChatPanel.tsx`, `GroupChatThread.tsx`, `ChatGroupsView.tsx` | 3–8s |
| Admin sidebars | `SchoolAdminSidebar.tsx`, etc. | 60s |

| **Solution** | Increase public feed staleTime + disable interval when tab hidden (`document.visibilityState`); websockets later only if justified |
| **Risk** | Low for public; messaging UX tradeoff |

### WEB-005 — `PublicEvents.tsx` size (P2, **Verified**)

| **LOC** | ~4,239 |
| **Root cause** | Hard to memoize; large re-render surface |
| **Solution** | Extract feed, auth, calendar, ads into child modules (no UI redesign); `memo` list items |

### WEB-006 — Vite chunk warning threshold (P3, **Verified**)

| **Path** | `vite.config.ts` — `chunkSizeWarningLimit: 1600` |
| **Solution** | Lower after splitting so regressions fail CI |

### WEB-007 — Duplicate layout fetches (P2, **Suspected**)

| **Pattern** | Sidebars + page both query schools/features/action-items |
| **Solution** | Query key factories; lift shared queries to layout; Phase 5.2 |

### WEB-008 — `invalidateQueries` breadth (P2, **Suspected**)

| **Pattern** | 195+ `invalidateQueries` usages; some may over-invalidate |
| **Solution** | Audit hot mutations; narrow keys |

---

## Mobile (`mobile/`)

### MOB-001 — Server-state cache (P1, **Verified** — **Partial**)

| Field | Detail |
|-------|--------|
| **Layer** | Mobile |
| **Path** | `mobile/App.tsx`, `mobile/src/config/queryClient.ts` |
| **Root cause** | No shared cache; screens refetch independently. |
| **Measurement** | `@tanstack/react-query` added; **no** `useQuery` in `EventsScreen.tsx` yet. |
| **Solution** | Migrate feed/calendar/search to hooks; optional AsyncStorage persist (MOB-005). |
| **Risk** | Low |
| **Testing** | Navigate Events → Search → back; network deduplication |

### MOB-002 — `EventsScreen.tsx` complexity (P1, **Verified** — **Partial**)

| Field | Detail |
|-------|--------|
| **Layer** | Mobile |
| **Path** | `mobile/src/screens/EventsScreen.tsx` |
| **Root cause** | ~4,667 LOC; parallel `useEffect` loaders (feed, calendar markers, upcoming, ads, engagement). |
| **Measurement** | `fetchEvents` + `loadMoreFeed` with `limit`/`cursor`; calendar still bulk `500`. |
| **Solution** | Extract hooks; align query keys with web; reduce duplicate `getApprovedEvents` calls. |
| **Risk** | Medium — regression surface |
| **Testing** | Guest + logged-in; all schools tab; calendar date filter |

### MOB-003 — Image loading (P2, **Verified** — **Partial**)

| Field | Detail |
|-------|--------|
| **Layer** | Mobile |
| **Path** | `CachedImage.tsx`; `InshortsPagedFeed`, `EventPostPublicContent`, `FeedStyleEventPostFull` |
| **Root cause** | RN `Image` has no disk cache; feeds load full URLs. |
| **Measurement** | Feed heroes use `expo-image`; avatars/logos elsewhere still RN `Image`. |
| **Solution** | Expand `CachedImage`; backend thumbnails (MED-002). |
| **Risk** | Low |
| **Testing** | Scroll feed; airplane mode after first load |

### MOB-006 — Application startup (P2, **Verified** — **Open**)

| Field | Detail |
|-------|--------|
| **Layer** | Mobile |
| **Path** | `mobile/App.tsx` — `useFonts`, `SplashScreen`, welcome `AsyncStorage`, `authLoading` |
| **Root cause** | Shell blocked until fonts + auth hydration + welcome decision. |
| **Measurement** | Code inspection; **no** release-build timing captured. |
| **Solution** | Render shell with system font fallback optional; parallelize non-critical fetches post-paint. |
| **Risk** | Medium — branding constraint |
| **Testing** | Cold start on mid-tier Android release APK |

### MOB-004 — List virtualization (P2, **Suspected**)

| **Evidence** | `InshortsPagedFeed.tsx` custom paging — verify FlashList/FlatList `windowSize` |
| **Solution** | Profile scroll FPS on low-end Android |

### MOB-005 — No persistent public cache (P2, **Verified**)

| **Evidence** | AsyncStorage for prefs only (grep); feeds not persisted SWR-style |
| **Solution** | Phase 7.3 — bounded cache + logout clear |

---

## Media, nginx, VPS

### MED-001 — Uploads through Node (P2, **Verified**)

| **Path** | `main.ts` — `app.useStaticAssets(..., '/uploads/')` |
| **Impact** | Every image hits NestJS on single core |
| **Solution** | nginx `location /uploads/` with `alias` + `Cache-Control` for public blobs; keep auth uploads behind API |

### OPS-002 — Gzip / HTTP2 / caching (P2, **Suspected**)

| **Note** | Not fully audited in repo — verify `sites-enabled/sembuzz` on VPS (Phase 9) |
| **Solution** | Long cache for hashed `assets/*`; short cache for `index.html` |

### MED-002 — No image variants (P2, **Verified**)

| **Path** | Upload handlers store originals only (`utils/image.ts` resolves full URL) |
| **Solution** | Phase 8 — thumbnail generation on upload + fallback to original |

---

## Multi-tenant caching (Phase 4 prep)

| Candidate | Scope key | Initial TTL (starting point) | Status |
|-----------|-----------|------------------------------|--------|
| `GET events/categories?schoolId` | `schoolId` | 5–15 min | Suspected benefit |
| Public approved feed page 1 | `schoolId` + filters + cursor | 30–60s | High benefit |
| Master admin overview summary | `schoolId` + role hash | 15–60s | High — after split endpoint |
| Dashboard aggregates | `schoolId` or platform | 15–60s | Medium |
| Permissions / JWT | **Do not cache** | — | — |

**No Redis** unless in-memory + TTL insufficient under measured load on 4 GB VPS.

---

## Role-specific notes

| Portal | Primary concern |
|--------|-----------------|
| Super Admin | School create emails sequential; large forms OK |
| Master Admin | Overview + unpaginated posts |
| School Admin | Sidebar 60s polling × 2 queries |
| Category / Subcategory | Message panels 4–8s polling |
| Public `/events` | 15s polling + 500 events fetch |
| External Admin | 60s sidebar polling |

---

## Testing requirements (global)

1. **Regression:** Login all portals; one CRUD per domain; mobile release smoke against staging API.
2. **API contract:** Mobile store builds must accept new optional pagination params with old defaults.
3. **Performance:** Before/after — Vite `build` chunk sizes; local autocannon **staging only** on `/events/approved` and overview (not production).
4. **DB:** `prisma migrate deploy` on staging copy; `EXPLAIN` for new indexes.
5. **Security:** Cached responses must include tenant scope; ban/permission change clears cache.

---

## Recommended implementation sequence (maps to your phases)

| Step | Phase | Work item |
|------|-------|-----------|
| 1 | 2.1 | Request timing interceptor + correlation ID |
| 2 | 5.1 / 6.1 | `React.lazy` portal splits + vendor chunks |
| 3 | 2.3 / 6.3 | Paginate `/events/approved` + remove extra counts |
| 4 | 2.4 | Overview summary endpoint + optional cache |
| 5 | 5.3 | `QueryClient` defaults + query key factories |
| 6 | 5.4 | Server pagination master admin posts / users |
| 7 | 4.x | Bounded in-memory cache for public categories |
| 8 | 7.x | Mobile Query + expo-image |
| 9 | 8–9 | nginx uploads + image variants |

---

## Complete findings register

Each row uses the Phase 1 required fields. **Evidence:** Verified = code/build proof; Suspected = needs runtime confirmation.

| ID | Layer | File / symbol | Root cause (short) | Measurement | Sev | Solution (short) | Risk | Expected gain | Testing | Evidence |
|----|-------|---------------|-------------------|-------------|-----|------------------|------|---------------|---------|----------|
| WEB-001 | Web | `App.tsx`, `routes/*` | Eager admin imports | 2,158→505 KB main JS | P0 | Lazy portals | Low | Faster public FCP | Build + portal login | Verified |
| API-001 | API | `findApproved` | Extra counts, 500 rows | Default limit 100 | P0 | Pagination | Low | Smaller payloads | Feed/mobile | Verified |
| WEB-004 | Web | 16 files `refetchInterval` | Timer-driven refetch | 3s–60s intervals | P1 | Visibility-aware | Low | Lower QPS | Network tab idle | Verified |
| API-002 | API | `getOverview` | Many parallel DB calls | Code / prod 500s | P1 | Summary + cache | Med | Faster school detail | Role-scoped | Verified |
| CACHE-001 | API | `schools.service` cache | No invalidation | TTL only | P1 | Hook writes | Med | Fresher data | Mutate category | Verified |
| MOB-002 | Mobile | `EventsScreen` | Mega-screen fetch | 4,667 LOC | P1 | Query hooks | Med | Deduped fetch | Tab navigation | Verified |
| API-003 | API | Multiple `findMany` | No page caps | grep `take:` sparse | P1 | Server pagination | Med | Admin table speed | Large school | Verified |
| WEB-007 | Web | Admin sidebars | Duplicate pending polls | 2×60s/sidebar | P1 | Shared query keys | Low | Fewer requests | Sidebar mount | Suspected |
| OPS-001 | API | Interceptor | No timing logs | Implemented | P1 | — | — | — | Log tail | Verified |
| API-004 | API | `email.service` | `await sendMail` | Code | P2 | Async queue | Med | Faster writes | Provision school | Verified |
| API-005 | DB | `Event` indexes | No composite for feed sort | Schema | P2 | Migration after EXPLAIN | Med | Faster feed | EXPLAIN | Suspected |
| API-N1-001 | API | direct-chats, etc. | N+1 in maps | Code | P2 | Batch queries | Med | Inbox latency | Prisma query log | Verified |
| MED-001 | Infra | `main.ts` static | Node serves uploads | Arch | P2 | nginx alias | Low | CPU for API | Image hit rate | Verified |
| WEB-005 | Web | `PublicEvents.tsx` | Huge component | 4,288 LOC | P2 | Split modules | Low | Re-render cost | Profiler | Verified |
| WEB-009 | Web | `App.tsx` public imports | Eager public pages | Imports | P2 | Lazy public routes | Low | Smaller entry | Build | Verified |
| MOB-005 | Mobile | — | No feed persist | Code | P2 | Persist Query | Med | Offline SWR | Airplane mode | Verified |
| MOB-006 | Mobile | `App.tsx` | Font/auth gate | Code | P2 | Progressive shell | Med | Startup | Release build | Verified |
| NET-001 | Infra | VPS location | RTT India-US | Not measured | P2 | CDN / region | Biz | TTFB | curl -w | Verified |
| WEB-008 | Web | `invalidateQueries` | Broad invalidation | 70+ sites | P3 | Narrow keys | Low | Less refetch | Mutation flows | Suspected |
| OPS-003 | Ops | Interceptor | No percentiles | Logs only | P3 | Metrics sink | Low | SLO tracking | Dashboard | Verified |

---

## Appendix — Verified measurements log

| Metric | Value | Source |
|--------|-------|--------|
| Web JS main chunk (minified) | ~**505 KB** (after split) | `web` `npm run build` |
| Web JS main chunk (before split) | ~2,158 KB | Prior session |
| Web CSS bundle | ~499 KB | same |
| `App.tsx` import lines | ~36 | `rg -c '^import '` |
| `PublicEvents.tsx` LOC | ~4,288 | `wc -l` |
| `EventsScreen.tsx` LOC | ~4,667 | `wc -l` |
| `/events/approved` default limit | 100 (max 500) | `events-public.controller.ts` |
| `refetchInterval` usages in `web/` | 33 | `rg refetchInterval web` |
| Prisma migrations | 65+ folders | `backend/prisma/migrations` |

---

## Appendix — Files reviewed (sample)

- `backend/src/main.ts`, `backend/src/prisma/prisma.service.ts`
- `backend/src/events-public.controller.ts`
- `backend/src/modules/master-admin/schools/schools.service.ts`
- `backend/src/modules/master-admin/dashboard/master-admin-dashboard.service.ts`
- `web/src/App.tsx`, `web/vite.config.ts`, `web/src/config/api.ts`
- `web/src/pages/PublicEvents.tsx` (header + grep patterns)
- `mobile/package.json`, `mobile/src/screens/EventsScreen.tsx`
- `DEPLOY_QUICK.md`

---

---

## Implementation log (2026-12-08)

| Item | Status | Notes |
|------|--------|--------|
| OPS-001 | Done | `CorrelationIdMiddleware` + `HttpPerformanceInterceptor`; env: `SLOW_REQUEST_MS` (default 1000), `LOG_REQUEST_TIMING=1` |
| Phase 2.1 | Done | DB time via Prisma `$use` + ALS; `dbDurationMs`/`dbQueryCount` in logs; P50/P95/P99 summary — see `BACKEND_OPTIMIZATION.md` |
| API-001 | Done | Removed extra `count()` on `/events/approved`; optional `limit`, `cursorUpdatedAt`, `cursorId`; `LOG_EVENTS_APPROVED=1` |
| WEB-001 | Done | Lazy admin portals under `web/src/routes/*`; main entry chunk **~504 KB** minified (was **~2,159 KB**) |
| WEB-002 | Done | `web/src/config/queryClient.ts` |
| WEB-003 | Done | Axios response logs gated to `import.meta.env.DEV` |
| WEB-006 | Done | `chunkSizeWarningLimit: 600` + vendor `manualChunks` |
| API-003 (partial) | Done | `master-admin` `listPosts` `take: 500` |
| API-002 (partial) | Done | `GET .../overview/summary` + 45s TTL; 2.4: `loadOverviewAggregates`, scoped SMA cache, invalidation registry |
| API-001 (web/mobile) | Done | Public home feed pages at **100** rows + cursor; calendar/search bulk **500** |
| WEB-001 (feed) | Done | `PublicEvents` `useInfiniteQuery` + **Load more news** |
| MOB-001 | Done | `@tanstack/react-query` + `QueryClientProvider` defaults in `mobile/App.tsx` |
| MOB-002 (partial) | Done | Feed `limit`/cursor + load more; `expo-image` via `CachedImage` on feed heroes |
| MOB-002 (feed images) | Done | `InshortsPagedFeed`, `EventPostPublicContent`, `FeedStyleEventPostFull` |

**Deploy:** push + VPS `npm run build` (web + backend) + `pm2 restart sembuzz-api`. Optional `.env`: `MASTER_ADMIN_OVERVIEW_CACHE_MS=45000`.

*Next: nginx `/uploads`, composite index API-005, reduce chat/public polling (WEB-004), deeper mobile Query migration.*

**Phase 10:** [`SECURITY_REGRESSION_VALIDATION.md`](SECURITY_REGRESSION_VALIDATION.md) — multi-tenant regression matrix + `deploy/scripts/security-smoke.sh`.

---

## Phase 1 completion checklist

| Requirement | Met |
|-------------|-----|
| Analyze `backend/`, `web/`, `mobile/`, `docs/` | Yes |
| Inspect entry points, routes, guards, layouts, hooks, images, deploy docs | Yes (sample + grep; not every file line-by-line) |
| Identify categories from spec (slow API, N+1, bundles, polling, etc.) | Yes — see [findings register](#complete-findings-register) |
| `docs/performance/PERFORMANCE_AUDIT.md` with required fields per issue | Yes — register + detailed sections |
| P0–P3 severity | Yes |
| Verified vs suspected separated | Yes |
| **OPTIMIZATION_PLAN.md** | **Created** — [`OPTIMIZATION_PLAN.md`](OPTIMIZATION_PLAN.md) |
| Phases 11–12 | [`PERFORMANCE_BASELINE.md`](PERFORMANCE_BASELINE.md), [`PERFORMANCE_TEST_REPORT.md`](PERFORMANCE_TEST_REPORT.md), [`README.md`](README.md) |
| Wait for approval before further implementation | Phases 2–10 implemented incrementally per project direction; use plan to gate further work |

**Phase 1 audit artifact:** this file. Implementation tracking: [OPTIMIZATION_PLAN.md](OPTIMIZATION_PLAN.md). Measurement: [PERFORMANCE_BASELINE.md](PERFORMANCE_BASELINE.md) + [PERFORMANCE_TEST_REPORT.md](PERFORMANCE_TEST_REPORT.md).