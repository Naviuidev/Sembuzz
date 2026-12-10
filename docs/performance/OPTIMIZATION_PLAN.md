# Optimization plan

**Infrastructure:** Hostinger KVM 1 — 1 vCPU, 4 GB RAM, Boston VPS; audience primarily India.  
**Constraint:** Single PM2 `sembuzz-api`, no Redis by default, append-only Prisma migrations.

## Process (Phases 1–12)

| Phase | Scope | Status | Artifact |
|-------|--------|--------|----------|
| 1 | Audit — verify before fixing | **Done** | [`PERFORMANCE_AUDIT.md`](PERFORMANCE_AUDIT.md) |
| 2 | Backend monitoring & hot paths | **Mostly done** | [`BACKEND_OPTIMIZATION.md`](BACKEND_OPTIMIZATION.md) |
| 3 | Database indexes & pool | **Done** (batch) | [`DATABASE_OPTIMIZATION.md`](DATABASE_OPTIMIZATION.md) |
| 4 | Caching architecture | **Done** | [`CACHING_ARCHITECTURE.md`](CACHING_ARCHITECTURE.md) |
| 5 | Admin portal web | **Done** | [`ADMIN_OPTIMIZATION.md`](ADMIN_OPTIMIZATION.md) |
| 6 | Public website | **Done** | [`WEBSITE_OPTIMIZATION.md`](WEBSITE_OPTIMIZATION.md) |
| 7 | Mobile / Expo | **Done** | [`MOBILE_OPTIMIZATION.md`](MOBILE_OPTIMIZATION.md) |
| 8 | Media / uploads | **Done** | [`MEDIA_OPTIMIZATION.md`](MEDIA_OPTIMIZATION.md) |
| 9 | Nginx / PM2 / VPS | **Templates ready** | [`VPS_OPTIMIZATION.md`](VPS_OPTIMIZATION.md) |
| 10 | Security regression | **Done** | [`SECURITY_REGRESSION_VALIDATION.md`](SECURITY_REGRESSION_VALIDATION.md) |
| 11 | Testing & acceptance | **Ongoing** | [`PERFORMANCE_TEST_REPORT.md`](PERFORMANCE_TEST_REPORT.md), [`PERFORMANCE_BASELINE.md`](PERFORMANCE_BASELINE.md) |
| 12 | Documentation | **This index** | [`README.md`](README.md) |

**Approval note:** Phase 1 specified waiting before implementation. Subsequent phases were implemented incrementally in-repo; use this plan + audit register to review or pause further work.

## Priority order (highest impact, lowest risk first)

1. **Observability** — correlation ID, slow request logs, Prisma DB time, optional P95 summary (`LOG_HTTP_METRICS_SUMMARY=1`).
2. **Public feed payload** — `/events/approved` pagination, remove redundant counts, composite indexes.
3. **Web entry bundle** — lazy admin portals + route-scoped auth providers.
4. **Multi-tenant cache keys** + bounded server TTL + invalidation registry.
5. **Admin/dashboard** — shared sidebar queries, `refetchIntervalWhenVisible`, overview cache.
6. **Mobile** — Query persist (public only), feed page size, focused polling.
7. **Media** — WebP variants, nginx public uploads.
8. **Infra** — nginx static/CDN headers, PM2 ecosystem, single worker.
9. **Remaining backlog** — WEB-004 polling reduction, full `EventsScreen` → `useInfiniteQuery`, admin table pagination (API-003).

## Implementation rules

- One logical change per deploy when possible; run [`security-smoke.sh`](../../deploy/scripts/security-smoke.sh) after perf deploys.
- Record **baseline vs after** in [`PERFORMANCE_BASELINE.md`](PERFORMANCE_BASELINE.md).
- Do not claim % improvement without same tool + environment.
- k6 / load tests **staging only**; stop if error rate or CPU threshold exceeded.

## Per-optimization documentation template

For each merged optimization, add a subsection under **Implemented optimizations** in [`PERFORMANCE_TEST_REPORT.md`](PERFORMANCE_TEST_REPORT.md) (or link a PR) using:

- Issue identified · Root cause · Files modified · Code/DB changes · Dependencies
- Baseline · Post-change · % if measurable · Regression · Limits · Deploy · Rollback