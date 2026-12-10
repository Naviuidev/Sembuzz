# Performance baseline and comparisons

Record **before** starting an optimization and **after** each significant deploy.  
Do not invent server P95 numbers — use VPS logs, k6, or Lighthouse.

## Test environment metadata (copy per run)

| Field | Value |
|-------|--------|
| Date (UTC) | |
| Git SHA | `git rev-parse --short HEAD` |
| Environment | local lab / staging / production read-only |
| API base | |
| Web URL | |
| Dataset | e.g. schools N, events M, users K |
| Device (web/mobile) | |
| Network | e.g. India 4G, Boston Wi‑Fi, throttled Slow 3G |
| Workload | e.g. k6 10 VUs, 60s; Lighthouse mobile |

---

## Backend (API server processing)

**Target (engineering):** common read APIs **P95 &lt; 200 ms** server `durationMs` under agreed workload on staging (excludes India↔Boston RTT).

| Endpoint / pattern | Baseline | After | Tool | Workload | Notes |
|--------------------|----------|-------|------|----------|-------|
| `GET /events/approved` | Extra `count()` + up to 500 rows (audit) | Cursor + `limit` 50–100; counts removed | Code review + `LOG_EVENTS_APPROVED` | — | See API-001 |
| `GET /events/approved` P95 `durationMs` | *TBD staging* | *TBD* | `LOG_HTTP_METRICS_SUMMARY=1` | k6 public reads | |
| `GET /master-admin/schools/:id/overview` | Heavy aggregation every request | 45s TTL + invalidation | Metrics + manual | 1 user navigates school | API-002 |
| DB queries per inbox load | N+1 counts (audit) | Batched unread | EXPLAIN + `dbQueryCount` in logs | — | API-N1-001 |
| Error rate under load | *TBD* | *TBD* | k6 `http_req_failed` | Gradual VUs | Stop if &gt; 1% |

### How to measure server time only (VPS)

```bash
# On VPS (no client RTT):
curl -w 'TTFB: %{time_starttransfer}s\n' -o /dev/null -s http://127.0.0.1:3000/health
# With metrics enabled in .env:
pm2 logs sembuzz-api --lines 100 | grep http_metrics_summary
```

---

## Website (laboratory)

**Targets (engineering):** LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 (lab); field **p75** when CrUX/RUM available.

| Metric | Baseline (audit) | Current (local build) | Target | Tool |
|--------|------------------|------------------------|--------|------|
| Main entry JS (`index-*.js`) | ~2,159 KiB min (monolith) | **259.5 KiB** (2025-12-11 `measure-bundle`) | Reduced | `npm run measure-bundle` |
| Total JS (all chunks) | ~2,159 KiB (single chunk era) | **2,206 KiB** (186 lazy chunks) | Lazy load admin | `measure-public-bundle.mjs` |
| LCP (public `/`) | *TBD* | *TBD* | ≤ 2.5s | Lighthouse mobile |
| INP | *TBD* | *TBD* | ≤ 200ms | Lighthouse / CrUX |
| CLS | *TBD* | *TBD* | ≤ 0.1 | Lighthouse |
| Network requests (first load `/`) | *TBD* | *TBD* | Lower vs baseline | DevTools |

```bash
cd web && npm run measure-bundle
# Lighthouse CLI example:
# npx lighthouse https://sembuzz.com --preset=perf --form-factor=mobile --output=json
```

---

## Admin portal

| Metric | Baseline | After | Notes |
|--------|----------|-------|-------|
| Initial JS on `/school-admin` | Loaded with main bundle | Separate lazy chunk | Phase 5 |
| Dashboard duplicate `/me` on public `/` | 6 portals mounted | Route-scoped providers | Phase 6 |
| Sidebar pending-count queries | Independent 60s polls | Shared hooks (partial) | See ADMIN doc |
| Full-page spinner on tab refocus | *varies* | Stale-while-revalidate where implemented | |

---

## Mobile

| Metric | Baseline | After | Target | Tool |
|--------|----------|-------|--------|------|
| Cold start | *TBD* | *TBD* | 2–3s rep. devices | Xcode / Android release |
| Warm start | *TBD* | *TBD* | ~1s | Same |
| Feed first paint with cache | Manual fetch | Persisted public queries 24h | Immediate when hydrated | Device test |
| Duplicate `/events/approved` | Multiple in EventsScreen | Partial Query unify | Reduced | Network tab |

**Requirement:** profile **release** builds only, not Expo Go.

---

## Media

| Metric | Baseline | After | Tool |
|--------|----------|-------|------|
| Feed hero bytes | Full JPEG original | `.feed.webp` + fallback | DevTools size column |
| CPU on upload | Sync only | Queue concurrency 1 | VPS `top` during upload |

---

## VPS capacity

| Resource | Baseline | After | Tool |
|----------|----------|-------|------|
| PM2 RSS | *measure 24h* | *TBD* | `pm2 show sembuzz-api` |
| CPU avg under k6 | *TBD* | *TBD* | `vps-resource-snapshot.sh` during test |
| Swap used | *TBD* | Should stay ~0 | `free -h` |

---

## Changelog slot

Append dated rows when you complete a measurement campaign:

| Date | Change tested | Metric | Before | After | Environment |
|------|---------------|--------|--------|-------|-------------|
| 2025-12-11 | Web route split | index chunk | ~2159 KiB | 259.5 KiB | local `measure-bundle` |