# Database optimization (Phase 3)

Migration history is **append-only** (~65+ existing migrations preserved). New changes add migrations under `backend/prisma/migrations/`.

---

## Phase 3.1 — Prisma query optimization

**Status:** In progress (first remediation batch).

### Review method

| Step | Action |
|------|--------|
| 1 | Static scan of hot paths (`events/approved`, direct chat inbox, admin lists, overview/dashboard) |
| 2 | Classify: `include` depth, unbounded `findMany`, per-row `await` in loops, missing `select` |
| 3 | Prefer `select` + `count` / `groupBy`; batch relation loads; cap legacy lists |
| 4 | Indexes: additive `@@index` only; validate with `EXPLAIN` on staging before production deploy |

### Implemented (3.1 batch 1)

| Area | Issue | Fix |
|------|--------|-----|
| **API-N1-001** | Direct chat inbox / unread: one `count()` per conversation | Single `directMessage.findMany` (`conversationId`, `createdAt` only) + in-memory per-conversation unread |
| **API-N1-001** | Category-admin subcategory admin list: `findSubCategoryAssignments` per row | `findSubCategoryAssignmentsBatch` — 2 queries total |
| **API-001 / public feed** | `include` on approved/scheduled events | Explicit `PUBLIC_APPROVED_EVENT_SELECT` |
| **Public categories** | `include` on category list | `select` with nested subcategory `select` |
| **API-003** | Master-admin global posts list unbounded | `take: 500` + existing `select` |
| **API-005** | Feed filter `schoolId` + `status` + `ORDER BY updatedAt` | Migration `20261208120000_event_feed_composite_index` — `@@index([schoolId, status, updatedAt])` |

### Prisma patterns (project-wide)

```typescript
// Prefer
prisma.event.count({ where })
prisma.event.groupBy({ by: ['subCategoryId'], where, _count: { id: true } })
prisma.event.findMany({ where, select: { id: true, title: true }, take: 100 })

// Avoid for counters
const rows = await prisma.event.findMany({ where }); return rows.length;

// Avoid in loops
for (const id of ids) await prisma.x.findFirst({ where: { id } });
// Prefer
await prisma.x.findMany({ where: { id: { in: ids } } });
```

### Transactions

- Keep school delete / provisioning transactions as-is; duration dominated by intentional cascade deletes.
- New code: avoid long-held transactions around email or external HTTP.

### Raw SQL

Use only when profiling shows materially better plans **and** queries are fully parameterized. No raw SQL in this batch.

### Deploy

```bash
cd backend && npx prisma migrate deploy
```

On staging, before production:

```sql
EXPLAIN SELECT id FROM events
WHERE schoolId = '…' AND status IN ('published', …)
ORDER BY updatedAt DESC, id DESC LIMIT 100;
```

Expect possible use of `events_schoolId_status_updatedAt_idx`.

### Backlog (3.1+)

| ID | Target | Notes |
|----|--------|-------|
| API-003 | Remaining admin `findMany` without pagination | Phase 2.3 pattern |
| API-N1 | Subcategory `findReverted` loads all approved for dedupe | Replace with SQL `NOT EXISTS` or keyed subquery |
| API-005 | Platform-wide feed | **Done in 3.2** — `@@index([status, updatedAt])` |
| NOTIF | Inbox `findMany` without column `select` | Trim to displayed fields |
| SCHEMA | `DirectMessage` unread batch at scale | Cap or aggregate via SQL if unread rows explode |

### Files touched (batch 1)

- `backend/src/modules/user/direct-chats/user-direct-chats.service.ts`
- `backend/src/modules/subcategory-admin/subcategory-admin-relations.util.ts`
- `backend/src/modules/category-admin/subcategory-admins/subcategory-admins.service.ts`
- `backend/src/events-public.controller.ts`
- `backend/src/modules/master-admin/posts/posts.service.ts`
- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/20261208120000_event_feed_composite_index/migration.sql`

---

## Phase 3.2 — Database indexing

**Status:** Implemented (additive migrations only; no `migrate reset` / destructive `db push`).

### Method

1. Map **WHERE + ORDER BY** from hot services (public feed, dashboards, admin pending queues, notifications, chat).
2. Compare existing `@@index` in `schema.prisma` (~68 migrations preserved).
3. Run **`EXPLAIN`** on a DB clone or local MariaDB (`backend/prisma/scripts/explain-index-checks.sql`).
4. Add **composite** indexes only where plans showed `Using filesort` / wrong `key` choice.
5. **Do not drop** legacy single-column indexes in this pass (avoid production risk); revisit after slow-query log review.

### EXPLAIN snapshot (local MariaDB, post-migrate)

| Query pattern | Before (typical) | After (key chosen) |
|---------------|------------------|---------------------|
| Platform feed `status IN (…) ORDER BY updatedAt` | `ALL` + filesort | `events_status_updatedAt_idx`, covering index |
| School scheduled `schoolId + status + publishAt ORDER BY publishAt` | `status` index + filesort | `events_schoolId_status_publishAt_idx`, `Using index` |
| Category pending `categoryId + status ORDER BY createdAt` | `status` only + filesort | `events_categoryId_status_createdAt_idx`, `Using index` |
| Users `schoolId + pending_approval ORDER BY createdAt` | `status` + filesort | `users_schoolId_status_createdAt_idx`, `Using index` |
| Blogs `schoolId + approved ORDER BY updatedAt` | `schoolId` + filesort | `blog_posts_schoolId_status_updatedAt_idx`, `Using index` |
| Upcoming `schoolId ORDER BY scheduledTo` | `schoolId` + filesort | `upcoming_posts_schoolId_scheduledTo_idx`, `Using index` |
| School feed `schoolId + status='published' ORDER BY updatedAt` | `schoolId` + filesort | `events_schoolId_status_updatedAt_idx`, `Using index` |

`status IN (…)` on small dev datasets may still pick `schoolId` + filesort; with production cardinality the `(schoolId, status, updatedAt)` composite is the intended plan.

### Migrations added

| Migration | Indexes |
|-----------|---------|
| `20261208120000_event_feed_composite_index` | `events(schoolId, status, updatedAt)` |
| `20261208130000_query_pattern_composite_indexes` | See below |

**`20261208130000` creates:**

| Table | Composite index | Query source |
|-------|-----------------|--------------|
| `events` | `(status, updatedAt)` | `GET /events/approved` without `schoolId` |
| `events` | `(schoolId, status, publishAt)` | `GET /events/scheduled` |
| `events` | `(categoryId, status, createdAt)` | Category-admin pending events |
| `events` | `(subCategoryAdminId, status)` | Subcategory-admin post stats / lists |
| `users` | `(schoolId, status, createdAt)` | Pending approvals, student lists |
| `blog_posts` | `(schoolId, status, updatedAt)` | Published blogs per school |
| `blog_posts` | `(status, updatedAt)` | Published blogs all schools |
| `upcoming_posts` | `(schoolId, scheduledTo)` | School upcoming/calendar |
| `user_help_queries` | `(schoolId, status)` | Dashboard / action-item counts |
| `category_admin_queries` | `(schoolId, status)` | Action-item counts |

### Already adequate (no change in 3.2)

| Area | Existing indexes | Notes |
|------|------------------|-------|
| `user_notification_inbox` | `(userId, deliveredAt)`, `(userId, readAt)` | Inbox sort + unread count already use index |
| `direct_messages` | `(conversationId, createdAt)` | Message history + batched unread |
| `direct_conversations` | `unique(schoolId, userOneId, userTwoId)`, `(schoolId, lastMessageAt)`, `(schoolId, status)` | Inbox ordering |
| `external_*_requests` | `(schoolId, status)` etc. | Pipeline/post pending counts |
| `club_group_chat_requests` | `(schoolId, status, createdAt)` | Messaging action items |
| Admin `platformUserId` | Per-role `@@index([platformUserId])` | Login / identity lookups |

### Deferred (not enough evidence)

| Candidate | Reason |
|-----------|--------|
| `events(schoolId, status, publishedAt)` | Master-admin post lists use `publishedAt` sort but often wide status `IN`; validate on staging slow log first |
| `events(schoolId, categoryId, status)` | `(categoryId, status, createdAt)` covers category-admin path; school scoped via category FK |
| Drop redundant `@@index([schoolId])` on `events` | Left-prefix of composite covers many plans; dropping needs production `EXPLAIN` + write-path audit |

### Storage & write cost

- Each secondary index duplicates **indexed column values** per row (~tens of bytes per index entry for UUID/varchar keys).
- **11 new composites** on write-heavy tables (`events`, `users`, `blog_posts`): each `INSERT`/`UPDATE` on indexed columns maintains extra B-tree pages.
- On a 1 vCPU VPS this is acceptable versus repeated **filesorts** on feed and admin dashboards; monitor disk after deploy (`information_schema.tables` / Hostinger panel).
- **Reads** on hot list endpoints should drop CPU and latency; **writes** (event approve, user signup, blog publish) pay a small extra index maintenance cost.

### Deploy & verify

```bash
cd backend && npx prisma migrate deploy
mysql … < backend/prisma/scripts/explain-index-checks.sql
```

Never run `prisma migrate reset` or `db push --force-reset` against production.

### Re-validation checklist

- [ ] Run `explain-index-checks.sql` on staging with production-like row counts
- [ ] Confirm P95 of `GET /events/approved` and school dashboards after deploy (`LOG_HTTP_METRICS_SUMMARY=1`)
- [ ] If `status IN (…)` still filesorts at scale, consider narrowing status in query or splitting published vs scheduled fetches

---

## Phase 3.3 — Database connection management

**Status:** Implemented (audit + docs; pool size unchanged from production default).

### Verified architecture

| Topic | Finding |
|-------|---------|
| **Shared client** | `@Global()` `PrismaModule` → one `PrismaService` (`extends PrismaClient`) per Nest process; all modules inject it. |
| **Lifecycle** | `onModuleInit` → `$connect()`; `onModuleDestroy` → `$disconnect()`; `main.ts` `enableShutdownHooks()` for SIGTERM. |
| **Prisma version** | `@prisma/client` **5.20.0** (`backend/package.json`). |
| **Pool config** | **DATABASE_URL** query params (not hard-coded in `PrismaService`). |
| **Deploy shape** | Single PM2 app `sembuzz-api` (`DEPLOY_QUICK.md`) — **1 process** unless you deliberately cluster. |
| **CLI scripts** | `src/scripts/*` use their own `PrismaClient` and `$disconnect()` in `finally` — OK; do not run seeds during traffic spikes. |

### Prisma 5.20 MySQL URL parameters (relevant)

| Param | Default (if omitted) | Role |
|-------|----------------------|------|
| `connection_limit` | `num_physical_cpus × 2 + 1` | Max connections in **this** Prisma pool |
| `pool_timeout` | `10` (seconds) | Wait for a free pool connection before error |
| `connect_timeout` | `5` (seconds) | TCP/auth handshake timeout |

There is **no** global per-query timeout in Prisma 5 for the default MySQL driver. Slow queries are observed via middleware (`addPrismaQueryDuration`) and HTTP metrics (`LOG_HTTP_METRICS_SUMMARY=1`). For bounded work, use **interactive transaction** `timeout` / `maxWait` or MySQL `max_execution_time` on the server for ad-hoc guardrails.

### Recommended settings — 4 GB VPS (Hostinger KVM 1, 1 vCPU)

**Do not** increase `connection_limit` without measuring MySQL headroom.

| Layer | Recommendation |
|-------|----------------|
| **PM2** | **1** instance of `sembuzz-api` (documented deploy). Avoid `pm2 start -i max` on this VPS. |
| **DATABASE_URL** | `connection_limit=3` (current `.env.example`) — sufficient for Nest concurrency + background jobs on one worker. Local Docker dev: `connection_limit=5` is fine. |
| **Optional** | `pool_timeout=10&connect_timeout=5` (explicit defaults). |
| **Total from API** | `PM2_INSTANCES × connection_limit` → typically **3** connections. |
| **Reserve on MySQL** | +2–5 for phpMyAdmin, backups, `migrate deploy`, one-off scripts. |

If you move MySQL onto the **same** 4 GB box as the API, prioritize **`innodb_buffer_pool_size`** (often 1–1.5 GB on 4 GB RAM) over raising app pool size. Remote Hostinger MySQL is more often limited by **`max_connections`** and **hourly connection caps** — a small pool is correct.

Raising to `connection_limit=5` is reasonable only if you see pool timeout errors in logs **and** `SHOW STATUS LIKE 'Threads_connected'` shows headroom — not preemptively.

### Query and transaction timeouts

| Mechanism | Behavior in this repo |
|-----------|------------------------|
| **Interactive `$transaction(fn)`** | Prisma default **`maxWait` 2000 ms**, **`timeout` 5000 ms** unless overridden. |
| **Super Admin school CRUD/delete** | Explicit `{ maxWait: 10_000, timeout: 60_000 }` — long cascades; rare admin action. |
| **Other `$transaction` call sites** | Use defaults — keep transactions short; no email/HTTP inside tx (see Phase 3.1). |

### Connection leaks — risk assessment

| Risk | Mitigation |
|------|------------|
| Multiple clients in API | **None** — only `PrismaService` in `src/`. |
| Missing `$disconnect` on shutdown | **Low** — Nest lifecycle + shutdown hooks. |
| Scripts leaving connections open | **Low** — seeds/fix scripts call `$disconnect()`. |
| `start:dev` + remote DB | **Operational** — file-watch restarts churn connections; use local Docker or `start:stable`. |

### Boot-time audit (code)

`PrismaService` calls `auditPrismaDatabaseUrl()` on startup:

- **Warns** in `NODE_ENV=production` if `connection_limit` is missing or `> 8`.
- **Logs** pool summary when `PRISMA_LOG_CONNECTION=1` (no credentials).
- Set `PM2_INSTANCES` if you run clustered PM2 so warnings include total connection math.

### MySQL checks (on VPS or Hostinger panel)

```sql
SHOW VARIABLES LIKE 'max_connections';
SHOW STATUS LIKE 'Threads_connected';
SHOW STATUS LIKE 'Max_used_connections';
SHOW VARIABLES LIKE 'max_connections_per_hour';  -- shared hosting
```

Align `max_connections` ≥ `(API processes × connection_limit) + admin margin`. If `Max_used_connections` approaches `max_connections`, **shrink** app pool or instances — do not only raise MySQL.

### Files touched (3.3)

- `backend/src/prisma/prisma-database-url.util.ts`
- `backend/src/prisma/prisma.service.ts`
- `backend/.env.example`