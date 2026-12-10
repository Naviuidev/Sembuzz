# Admin portal optimization

**Full write-up:** [`ADMIN_PORTAL_OPTIMIZATION.md`](ADMIN_PORTAL_OPTIMIZATION.md)

Phase 5 deliverables:

- Per-portal `React.lazy` routes and shared layout query hooks
- `adminQueryKeys` / `protectedQueryKey` with school and actor scope
- `refetchIntervalWhenVisible` for polling
- `clearPortalQueryCaches` on logout per portal auth context

## Acceptance (Phase 11)

- Navigate between admin sections without downloading unrelated portals twice
- Dashboard shows cached summary while refetching (no full-page block where implemented)
- No duplicate pending-count storms from sidebar (target: shared hooks)
- Paginated / capped lists on heavy tables (ongoing API-003)