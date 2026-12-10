# SemBuzz performance program

Documentation for the Hostinger **KVM 1** (1 vCPU, 4 GB RAM) performance initiative.  
**Engineering targets are goals, not guarantees** — always record device, network, dataset, and workload (see [`PERFORMANCE_BASELINE.md`](PERFORMANCE_BASELINE.md)).

## Document index (Phase 12)

| Document | Purpose |
|----------|---------|
| [`PERFORMANCE_AUDIT.md`](PERFORMANCE_AUDIT.md) | Phase 1 — verified findings, bottlenecks, risks |
| [`OPTIMIZATION_PLAN.md`](OPTIMIZATION_PLAN.md) | Phased roadmap, status, approval note |
| [`PERFORMANCE_BASELINE.md`](PERFORMANCE_BASELINE.md) | Before/after measurements |
| [`PERFORMANCE_TEST_REPORT.md`](PERFORMANCE_TEST_REPORT.md) | Acceptance runs, k6/Lighthouse results |
| [`BACKEND_OPTIMIZATION.md`](BACKEND_OPTIMIZATION.md) | API metrics, pagination, deferred work |
| [`DATABASE_OPTIMIZATION.md`](DATABASE_OPTIMIZATION.md) | Indexes, Prisma pool, EXPLAIN |
| [`CACHE_STRATEGY.md`](CACHE_STRATEGY.md) | Client + server cache (alias of architecture doc) |
| [`CACHING_ARCHITECTURE.md`](CACHING_ARCHITECTURE.md) | Full multi-tenant cache design |
| [`ADMIN_OPTIMIZATION.md`](ADMIN_OPTIMIZATION.md) | Admin portal (lazy routes, queries) |
| [`WEBSITE_OPTIMIZATION.md`](WEBSITE_OPTIMIZATION.md) | Public SPA |
| [`MOBILE_OPTIMIZATION.md`](MOBILE_OPTIMIZATION.md) | Expo / React Query persist |
| [`MEDIA_OPTIMIZATION.md`](MEDIA_OPTIMIZATION.md) | Sharp variants, nginx media |
| [`VPS_OPTIMIZATION.md`](VPS_OPTIMIZATION.md) | Nginx, PM2, VPS/MySQL |
| [`SECURITY_REGRESSION_VALIDATION.md`](SECURITY_REGRESSION_VALIDATION.md) | Phase 10 multi-tenant QA |
| [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md) | Performance-aware deploy |
| [`ROLLBACK_GUIDE.md`](ROLLBACK_GUIDE.md) | Revert optimizations safely |

## Quick commands

```bash
# Web bundle (lab)
cd web && npm run measure-bundle

# API smoke + security (anonymous)
API_URL=https://api.sembuzz.com ./deploy/scripts/security-smoke.sh

# Latency breakdown
API_URL=https://api.sembuzz.com ./deploy/scripts/measure-latency.sh

# VPS resources (on server)
bash deploy/scripts/vps-resource-snapshot.sh

# k6 load (staging only)
k6 run deploy/load-tests/k6-public-reads.js -e API_URL=https://api.staging.example
```