# Performance test report

Living document for **Phase 11** acceptance runs. Copy sections per release; link git SHA.

---

## Acceptance criteria summary

### Backend

| Criterion | Target | Verification |
|-----------|--------|--------------|
| Read API server P95 | **&lt; 200 ms** `durationMs` (agreed workload) | `LOG_HTTP_METRICS_SUMMARY=1`, k6 staging |
| Slow DB | Fewer `dbDurationMs` warnings | Logs, EXPLAIN |
| Payload size | Smaller JSON for feeds/lists | `responseBytes`, compare limit=50 vs 500 |
| Duplicate work | No redundant counts/N+1 hot paths | `dbQueryCount` per request |
| Errors under load | Stable (&lt; 1% failed) | k6 thresholds |
| VPS CPU/RAM | Within KVM 1 capacity | snapshot script during test |

### Website

| Criterion | Target | Verification |
|-----------|--------|--------------|
| LCP | ≤ 2.5s | Lighthouse lab; **p75** field when available |
| INP | ≤ 200ms | Lighthouse / INP API |
| CLS | ≤ 0.1 | Lighthouse |
| Initial render | Fast shell | Performance panel |
| JS bundle | Reduced entry | `npm run measure-bundle` |
| Requests / images | Fewer, smaller | DevTools, WebP variants |

### Admin

| Criterion | Verification |
|-----------|--------------|
| Responsive nav | Manual / no long blocks on route change |
| Dashboard cache | TanStack stale data visible quickly after first load |
| Section lazy load | Network shows chunk on first visit only |
| No duplicate profile/school/feature fetches | DevTools filter XHR on layout |
| Paginated tables | Server `take`/`cursor` where implemented |

### Mobile

| Criterion | Target | Verification |
|-----------|--------|--------------|
| Cold start | 2–3s (representative) | Release build |
| Warm start | ~1s where feasible | Release build |
| Cached feed | Renders when screen ready | Persist + offline |
| Scroll / navigation | Smooth | Profiler |
| Duplicate API calls | Reduced | Flipper / RN network |
| Slow network | Usable | Chrome throttling / device |

---

## Test scenarios (representative)

| ID | Scenario | Roles | Key APIs / UI |
|----|-----------|-------|----------------|
| S1 | Public home feed | Guest, Student | `GET /events/approved`, `/`, mobile Home |
| S2 | School admin dashboard | School Admin | `/school-admin`, dashboard summary |
| S3 | School overview | Master / SMA | `GET /master-admin/schools/:id/overview` |
| S4 | Category pending posts | Category Admin | pending events list |
| S5 | Notifications | Student | `GET /user/notifications/inbox` |
| S6 | Messaging unread | Student | unread count poll (Chat tab focus mobile) |
| S7 | Banner / sponsored | Guest | `GET /events/banner-ads`, sponsored |
| S8 | Scheduled publish | — | Wait cron; event appears on feed |

---

## Tools

| Tool | Use |
|------|-----|
| Chrome DevTools | Network, Performance, coverage |
| Lighthouse | LCP/INP/CLS lab |
| React Profiler | Admin re-renders |
| `web/npm run measure-bundle` | Vite chunk sizes |
| MySQL `EXPLAIN` | `backend/prisma/scripts/explain-index-checks.sql` |
| Prisma | `PRISMA_LOG=query` (dev only), `dbQueryCount` in prod logs |
| RN Profiler / Instruments | Mobile release |
| `deploy/scripts/measure-latency.sh` | DNS/TCP/TLS/TTFB |
| k6 | `deploy/load-tests/k6-public-reads.js` (**staging**) |

### k6 (staging)

```bash
# Install k6 locally; never max out production.
k6 run deploy/load-tests/k6-public-reads.js \
  -e API_URL=https://YOUR_STAGING_API \
  -e VUS=5 -e DURATION=60s
```

Increase `VUS` gradually; abort if 5xx &gt; 1% or VPS CPU sustained &gt; 90%.

---

## Run log

### Template

```
Release: ___________  SHA: ___________  Tester: ___________  Date: ___________

Environment: staging | production (read-only probes only)
Dataset note: ___________
Network: ___________

Backend P95 (top routes): ___________
k6: VUs ___ duration ___ http_req_failed ___ p95 ___

Lighthouse (https://sembuzz.com/): LCP ___ INP ___ CLS ___

security-smoke.sh: pass | fail

SECURITY_REGRESSION (Phase 10): pass | fail | partial

Sign-off: ___________
```

### Runs

| Date | SHA | Notes |
|------|-----|-------|
| *Pending* | — | Production: anonymous `security-smoke.sh` passed; `/health` 404 until backend deploy |

---

## Implemented optimizations (rollup)

Short entries — expand in PR descriptions or link commits.

### API-001 — Public feed pagination

| | |
|--|--|
| **Issue** | Large `/events/approved` + redundant count |
| **Root cause** | Unbounded `findMany` + extra `count()` |
| **Files** | `events-public.controller.ts`, web/mobile feed clients |
| **DB** | Composite indexes (Phase 3) |
| **Baseline** | Audit: up to 500 rows + count |
| **After** | `limit` 50–100 + cursor |
| **Regression** | Phase 10 matrix V1–V3 |
| **Deploy** | `prisma migrate deploy` + client build |
| **Rollback** | Revert API + clients; indexes safe to keep |

### WEB-001 / Phase 5–6 — Lazy portals & public entry

| | |
|--|--|
| **Issue** | ~2.1 MB entry chunk |
| **Root cause** | Eager admin imports |
| **Files** | `web/src/App.tsx`, `routes/portalLazy/*`, `RouteScopedAuthProviders` |
| **Baseline** | ~2159 KiB index (audit) |
| **After** | **259.5 KiB** index (2025-12-11 local) |
| **Regression** | Deep links + portal auth |
| **Rollback** | Git revert web build |

### Phase 7–9 — Mobile persist, media, nginx templates

See linked docs in [`README.md`](README.md). Post-deploy: run smoke + FILE1–3 checks + `measure-bundle` / latency scripts.

---

## Remaining limitations

- India ↔ Boston RTT dominates user-perceived latency ([PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md) NET-001).
- Production P95 not continuously stored — enable metrics summary on VPS for ongoing acceptance.
- CrUX p75 requires traffic volume.
- `EventsScreen` not fully migrated to `useInfiniteQuery` (MOB-002 backlog).
- Admin polling (WEB-004) still elevates QPS.