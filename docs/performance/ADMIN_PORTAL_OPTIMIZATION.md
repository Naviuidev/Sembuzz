# Admin portal performance (Phase 5)

Spec index: [`ADMIN_OPTIMIZATION.md`](ADMIN_OPTIMIZATION.md)

Web-side optimizations for all administrative portals: Super Admin, Platform Master Admin, School Master Admin, School Admin, Category Admin, Subcategory Admin, Ads Admin, External Admin.

Related: [CACHING_ARCHITECTURE.md](./CACHING_ARCHITECTURE.md), [BACKEND_OPTIMIZATION.md](./BACKEND_OPTIMIZATION.md).

## 5.1 Route-level code splitting — done (core)

| Layer | Behavior |
|-------|----------|
| **App shell** | Each portal is a top-level `React.lazy` route (`App.tsx`). |
| **Portal routes** | Each page is lazy-loaded via `routes/portalLazy/*` and `PortalLazyPage` (`routes/lazyPortalPage.tsx`). |
| **Public site** | `/` keeps `PublicEvents` eager; secondary public routes use `routes/publicLazyPages.ts`. |

Guards (`*ProtectedRoute`), redirects, and outer `Suspense` boundaries are unchanged.

**Backlog:** Lazy-load heavy in-page modals, editors, and chart libraries inside individual pages (5.4).

## 5.2 Admin layout optimization — partial

| Change | Status |
|--------|--------|
| Shared sidebar hooks with scoped query keys | School, Subcategory, External sidebars → `hooks/use*External*` + `protectedQueryKey` |
| Poll only when tab visible | `utils/refetchWhenVisible.ts` on sidebar + action bell |
| Clear portal cache on logout | All admin auth contexts + Super Admin `AuthContext` |
| Layout-level shared profile/school/flags providers | Backlog — audit per `*Layout.tsx` |
| Prevent duplicate dashboard fetches across tabs | Backlog — prefer summary endpoints + shared keys |

`masterAdminPortalAccess.ts` and `masterAdminSchoolSections.ts` are unchanged; no permission shortcuts.

## 5.3 TanStack Query — partial

| Item | Location |
|------|----------|
| Key factories (scoped) | `config/protectedQueryKey.ts`, `config/adminQueryKeys.ts` |
| Portal prefix eviction | `clearPortalQueryCaches` + `portalQueryPrefixes` on logout |
| Global defaults | `refetchOnWindowFocus: false`, `retry: 1` in `queryClient.ts` |
| Dashboard staleTime | `queryStaleTimes.adminDashboard` (30s) |
| Background refresh UX | `keepPreviousData` on School Admin dashboard summary |

**Backlog:**

- Scope `admin-action-items` by actor id.
- Replace broad `invalidateQueries` on public feeds with targeted helpers in `cacheInvalidation.ts`.
- Audit remaining `refetchInterval` (messaging panels, etc.).
- `enabled: false` until required route params exist on list pages.
- Paginated tables: `placeholderData: keepPreviousData` when server pagination lands (5.4).

## 5.4 Tables and forms — backlog (API + UI)

Most admin list endpoints still return unpaginated `findMany` (see PERFORMANCE_AUDIT API-003). Target pattern:

1. Server: `backend/src/common/pagination/*` on high-traffic admin lists.
2. Web: page index + page size in query keys; debounced search; default page size 20–50.
3. Virtualization only where row counts routinely exceed ~200 visible cells.
4. Lazy `React.lazy` for modals/editors/charts inside the page chunk.

## 5.5 Admin loading experience — partial

| Done | Pending |
|------|---------|
| `PortalAuthLoading` during auth init | Per-section skeletons on all dashboards |
| Layout renders while summary refetches (School Admin) | Independent sections for MA school detail tabs |
| Cached summary during refresh | Chart blocks that still gate entire page |

## Verification

```bash
cd web && npm run build
```

After deploy, use the browser Network tab: visiting `/` should not download `school-admin` or `master-admin` chunks; opening `/school-admin/dashboard` should load only that page’s chunk (plus shared vendor + layout deps), not every school-admin page at once.