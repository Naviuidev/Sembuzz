# Cache strategy

**Canonical detail:** [`CACHING_ARCHITECTURE.md`](CACHING_ARCHITECTURE.md) (multi-tenant L0 client / L1 server, query keys, invalidation).

## Summary

| Layer | Technology | Tenant safety |
|-------|------------|---------------|
| L0 Web/Mobile | TanStack Query | Keys include `schoolId`, `userId`, portal prefix |
| L1 Server | `BoundedTtlCache` | Scope hashes for School Master Admin; registry invalidation |
| HTTP / CDN | nginx `Cache-Control` | Public assets immutable; API `no-store`; upload allowlist |
| Not used | Redis | Single PM2 worker default |

## Performance acceptance

- Logout clears portal/user caches (`clearPortalQueryCaches`, `clearUserScopedQueryCaches`).
- Mutations invalidate server overview/dashboard caches for affected `schoolId`.
- Do not enable PM2 cluster without shared cache or accept stale admin metrics.

See Phase 10 security matrix §4 for regression checks after cache changes.