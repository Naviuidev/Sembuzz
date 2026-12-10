# Backend performance optimization

**Client + multi-tenant cache design (Phase 4):** see [`CACHING_ARCHITECTURE.md`](./CACHING_ARCHITECTURE.md).

## Phase 2.1 — Request performance monitoring

**Status:** Implemented in `backend/src/common/`.

### Captured per request (structured JSON logs)

| Field | Source |
|-------|--------|
| `method` | HTTP verb |
| `path` | Normalized route (`normalizeHttpPath` — Nest route template or path with `:id` segments) |
| `status` | Response status code |
| `durationMs` | Server processing time (handler + serialization) |
| `dbDurationMs` | Sum of Prisma query times in the same request (AsyncLocalStorage) |
| `dbQueryCount` | Number of Prisma operations in the request |
| `responseBytes` | `Content-Length` when set, else `-` |
| `correlationId` | `x-correlation-id` (middleware sets/propagates) |

Logs use `type: "http_request"`. **Never** logs bodies, `Authorization`, cookies, or passwords.

### When lines are emitted

| Condition | Level |
|-----------|--------|
| `durationMs >= SLOW_REQUEST_MS` (default **1000**) | `warn` |
| `dbDurationMs >= SLOW_DB_MS` (default **500**) | `warn` |
| `LOG_REQUEST_TIMING=1` | `log` for all requests |

Every request is still **recorded in memory** for percentiles (see below), even when not logged.

### P50 / P95 / P99 and slowest endpoints

`HttpPerformanceMetricsService` keeps a bounded sliding window (per route + global).

Periodic summary log (`type: "http_metrics_summary"`):

- Global `p50Ms`, `p95Ms`, `p99Ms`
- `slowestByP95` — top routes by P95 (default **10**)

Enable on VPS:

```env
LOG_HTTP_METRICS_SUMMARY=1
REQUEST_METRICS_INTERVAL_MS=120000
HTTP_METRICS_TOP_ROUTES=10
```

### Files

| File | Role |
|------|------|
| `common/middleware/correlation-id.middleware.ts` | Correlation ID |
| `common/middleware/request-performance.middleware.ts` | AsyncLocalStorage for DB timings |
| `common/interceptors/http-performance.interceptor.ts` | Timing + logging |
| `common/performance/http-performance-metrics.ts` | Percentiles + summary |
| `common/performance/request-performance.context.ts` | Prisma duration accumulation |
| `common/performance/http-path.util.ts` | Path normalization |
| `prisma/prisma.service.ts` | Prisma `$use` query timing |

### Identifying slow endpoints after deploy

1. Enable `LOG_HTTP_METRICS_SUMMARY=1` and tail PM2: `pm2 logs sembuzz-api --lines 200`.
2. Watch `HttpPerformance` **warn** lines for `http_request` with high `durationMs` or `dbDurationMs`.
3. Use `slowestByP95` in summary JSON to prioritize optimization.

### Limitations

- DB time is Prisma round-trip only (not connection pool wait isolated).
- Percentiles are **in-process** since last restart (not durable across PM2 reloads).
- No PII in metrics keys — paths normalize UUIDs to `:id`.

---

## Phase 2.2 — NestJS application optimization

**Status:** Partial — core patterns in place; more endpoints can adopt the same utilities.

### Review summary

| Area | Finding | Action |
|------|---------|--------|
| **AppModule** | Single root module, global Prisma | `DeferredWorkModule`, `BootstrapModule` added |
| **main.ts** | Global `ValidationPipe` | `enableShutdownHooks()` for graceful Prisma disconnect |
| **Middleware** | Correlation + ALS | Unchanged; order preserved |
| **Interceptors** | Http performance | Unchanged (Phase 2.1) |
| **Exception filters** | Multer-only per controller | Global `HttpExceptionLoggingFilter` + `correlationId` on JSON errors |
| **Validation pipes** | Whitelist + transform | No change (correct) |
| **Auth guards** | Per-module JWT guards | No bypass for perf |
| **PrismaService** | `@Global()` singleton | Confirmed; `$use` query timing only |
| **Email** | Blocking SMTP on writes | **Non-critical onboarding/contact** → `DeferredWorkService` |
| **Scheduled tasks** | `ScheduleModule` + publish cron | Left on cron (appropriate for 1 vCPU) |

### Deferred work queue (`DeferredWorkService`)

- Bounded queue (`DEFERRED_WORK_MAX_QUEUE`, default **500**).
- Concurrency (`DEFERRED_WORK_CONCURRENCY`, default **2** on 1 vCPU).
- Retries with exponential backoff (`DEFERRED_WORK_RETRY_MS`, default **2000**).
- Structured logs: `deferred_work_retry`, `deferred_work_failed`.

**Moved off HTTP thread (examples):**

- Super Admin create school — school admin + ads admin onboarding emails.
- Master Admin developer layer — school master admin onboarding email.
- Public contact form submission email.

**Remain synchronous (by design):** OTP, password reset, and login verification emails — user flow depends on immediate send attempt; failures still surface to the client.

`emailSent: true` on onboarding means **queued for delivery**, not SMTP round-trip complete.

### Bounded concurrency

- `common/async/bounded-concurrency.ts` — `mapWithConcurrency`.
- Applied: Super Admin feature validation; Category Admin subcategory admin list enrichment.

### Upload directories at startup

- `UploadDirectoriesService` creates common `uploads/*` paths with `fs.promises.mkdir` once at boot.
- Multer `existsSync/mkdirSync` in controllers remain as fallback; hot path avoids first-hit sync mkdir when dirs already exist.

### Master Admin overview cache invalidation

- See **Phase 2.4** for overview build + invalidation registry.

### Env (deferred work)

```env
DEFERRED_WORK_CONCURRENCY=2
DEFERRED_WORK_MAX_QUEUE=500
DEFERRED_WORK_RETRY_MS=2000
```

### Not in this pass (follow-up)

- Defer remaining ~40 `await emailService` call sites (onboarding in school/category admins).
- Replace per-request `mkdirSync` in all multer configs.
- N+1 fixes in `user-direct-chats.service.ts` (batched queries).
- Durable queue (DB/Redis) if in-process retries prove insufficient after VPS metrics review.

---

## Phase 2.3 — Role-specific API optimization (pagination)

**Status:** Foundation + high-traffic lists implemented. Remaining module families can adopt the same helpers.

### Shared utilities (`common/pagination/`)

| Utility | Use |
|---------|-----|
| `parseOffsetPagination` | Admin tables — `page`, `pageSize` (max **100**, default **50**) |
| `parseCursorLimit` | Feeds — `limit`, `cursorUpdatedAt`, `cursorId` (max **500**, default **100**) |
| `parseCreatedAtCursorLimit` | Notifications / chat — `cursorCreatedAt` + `cursorId` |
| `fetchOffsetList` | Legacy **array** when no pagination params; `{ items, page, pageSize, total }` when `page` or `pageSize` sent |

### Implemented endpoints

| Module | Endpoint | Style | Legacy behaviour |
|--------|----------|--------|------------------|
| **public / events** | `GET /events/approved` | Cursor | (Phase 2 earlier) |
| **public** | `GET /public/blogs`, `/events/blogs` | Cursor `limit` + `cursorUpdatedAt`/`cursorId` | Default **100**, max **200** |
| **master-admin** | `GET .../schools/:id/posts` | Offset | Array, cap **500** |
| **master-admin** | `.../users` | Offset | Array, cap **500** (was 1000) |
| **master-admin** | `.../blogs`, `banner-ads`, `sponsored-ads` | Offset | Array, caps **200** |
| **master-admin** | `.../upcoming` | Offset on merged list | Cap **500**; sources capped **300** each |
| **user** | `GET user/notifications/inbox` | Cursor on `deliveredAt` | Default **100**, max **200** |
| **user** | `GET user/direct-chats/:id/messages` | `beforeCreatedAt`/`beforeId` | Unchanged **200** asc when omitted |
| **school-admin** | `GET students/approved`, `automated` | Offset | Array, cap **500** |

### Backward compatibility

- Existing web/mobile clients that omit pagination query params still receive a **plain JSON array** (same shape as before).
- Optional `page` / `pageSize` or cursor params return **`{ items, ... }`** without breaking old consumers.
- No response fields removed from list `select` / `include` sets.

### Follow-up by module family (audit backlog)

- **category-admin / subcategory-admin:** event & blog pending lists, queries
- **ads-admin / external-admin:** pipeline and post-request lists
- **super-admin:** schools directory (if large), fetch-events sync UI pages
- **platform-user:** batched lookups (N+1 in direct-chats inbox)
- **Group chat / club chat:** message history cursor (same pattern as direct chat)

### Safe maximums (enforced in code)

| Constant | Value |
|----------|-------|
| `MAX_ADMIN_PAGE_SIZE` | 100 |
| `MAX_FEED_LIMIT` | 500 |
| `MAX_LEGACY_ADMIN_LIST` | 500 |

---

## Phase 2.4 — Master Admin school overview (`GET .../schools/:id/overview`)

**Status:** Implemented.

### Query strategy

| Data | Approach |
|------|----------|
| Posts, users, blogs, upcoming, ads, clubs (count) | `prisma.*.count` |
| Per-subcategory post totals | `event.groupBy({ by: ['subCategoryId'], _count })` with status filter |
| Enabled features, admins, clubs list, social links | `findMany` with narrow `select` only where the UI needs rows |
| Category hierarchy | `category.findMany` + admin `select` / join tables — **not** full event/blog loads |

Summary and full overview share **`loadOverviewAggregates`**; full overview runs school load, category tree, aggregates, and `groupBy` in **one `Promise.all`** (four parallel DB batches).

### Tenant-safe caching

- `BoundedTtlCache` — default **45s** TTL, **64** entries (`MASTER_ADMIN_OVERVIEW_CACHE_MS` / `MASTER_ADMIN_OVERVIEW_CACHE_MAX`).
- Keys: `{schoolId}:platform` for platform master admin; `{schoolId}:sma:{scopeHash}` for school master admin where `scopeHash` covers `sub`, sorted `allowedCategoryIds`, `allowedSubCategoryIds`, `allowedPortalSections`.
- Separate caches for **`/overview/summary`** (`summary:` prefix) and **`/overview`**.
- **No** cross-school or platform-wide cache entry shared with restricted SMA users.

### School master admin scope

- Category tree filtered at query (`id in allowed…`) and again in memory for defence in depth.
- Event/post counts and `groupBy` restricted to `allowedSubCategoryIds` when set.

### Invalidation registry

- `school-overview-cache.registry.ts` — `invalidateSchoolOverviewCache(schoolId)`; registered on module init.
- Wired after: school/category/subcategory CRUD; super-admin school update; developer-layer SMA; master-admin posts/blogs/social accounts; pending user approve/reject.

### Env

```env
MASTER_ADMIN_OVERVIEW_CACHE_MS=45000
MASTER_ADMIN_OVERVIEW_CACHE_MAX=64
```

**Phase 3 (database):** see [DATABASE_OPTIMIZATION.md](./DATABASE_OPTIMIZATION.md).

---

## Phase 2.5 — Admin dashboard optimization

**Status:** Implemented.

### Pattern

| Role | Critical path | Deferred / secondary |
|------|----------------|----------------------|
| **Master Admin** | `GET /master-admin/dashboard/summary` — Prisma `count` only | `GET …/recent-schools` — small `findMany` (8 rows) |
| **School Admin** | `GET /school-admin/dashboard/summary` | Category list / analytics pages unchanged |
| **Category Admin** | `GET /category-admin/dashboard/stats` — pending event `count` | Category tree + subcategory admin list still lazy on dashboard |
| **Subcategory Admin** | `GET /subcategory-admin/dashboard/stats` — pending / reverted / published counts | Scope from JWT; no full event lists on load |
| **Ads Admin** | `GET /ads-admin/dashboard/summary` — ad totals + active window counts | Ads analytics page unchanged |

**Super Admin** dashboard remains school list UI; **`/super-admin/action-items`** already uses `count` (no change).

### Counters (no full datasets)

- Posts: `total`, `pending`, `published`, `scheduled`, `draft` via filtered `event.count`.
- Students: `pending_approval` + approved (`active`/`banned`) user counts.
- Blogs, upcoming, external pipeline/post requests: `count`.
- Ads: `bannerAd` / `sponsoredAd` `count` + active schedule filter (`startAt`/`endAt`).
- Messaging: sum of pending club/student group create/delete requests.

### Caching

- `BoundedTtlCache` — `ADMIN_DASHBOARD_CACHE_MS` (default **30s**), `ADMIN_DASHBOARD_CACHE_MAX` (**48**).
- `admin-dashboard-cache.registry.ts` — registered per service; **`invalidateSchoolOverviewCache`** also calls `invalidateAdminDashboardCaches({ schoolId })`.

### Web

- School / ads / category / subcategory dashboards use summary/stats endpoints instead of loading full lists for stat cards.
- Master Admin loads **summary** first; **recent schools** in a separate query.