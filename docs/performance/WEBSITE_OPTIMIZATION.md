# Public website optimization

**Full write-up:** [`PUBLIC_WEB_OPTIMIZATION.md`](PUBLIC_WEB_OPTIMIZATION.md)

Phase 6 deliverables:

- `RouteScopedAuthProviders` — admin auth only on admin paths
- Deferred admin Bootstrap JS/CSS
- `PublicFeedImage`, lazy public tabs, feed page size 50
- Entry bundle ~**260 KiB** (see [`PERFORMANCE_BASELINE.md`](PERFORMANCE_BASELINE.md))

## Acceptance (Phase 11)

- Lighthouse mobile on `/`: track LCP, INP, CLS vs targets in [`PERFORMANCE_TEST_REPORT.md`](PERFORMANCE_TEST_REPORT.md)
- `npm run measure-bundle` after each web release
- Field data: CrUX p75 when available