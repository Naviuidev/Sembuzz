# Public website performance (Phase 6)

Spec index: [`WEBSITE_OPTIMIZATION.md`](WEBSITE_OPTIMIZATION.md)

Optimizations for `/`, public events, blogs, universities, registration, and student auth — without leaving the Vite + React SPA.

Related: [ADMIN_PORTAL_OPTIMIZATION.md](./ADMIN_PORTAL_OPTIMIZATION.md), [CACHING_ARCHITECTURE.md](./CACHING_ARCHITECTURE.md).

## 6.1 Initial page load — done (core)

| Change | Effect |
|--------|--------|
| **Route-scoped admin auth** (`App.tsx` `RouteScopedAuthProviders`) | Public `/` no longer mounts six admin `getMe` flows on boot |
| **No Bootstrap JS on public** | `bootstrapClient.ts` loads JS only via `AdminPortalLayout` / `AdminPortalAuthLayout` |
| **CSS split** | Admin + profile/apps/saved styles imported from portal/layout chunks, not `main.tsx` |
| **Public lazy routes** | Secondary public pages in `routes/publicLazyPages.ts` (Phase 5) |
| **Home tab lazy sections** | Search, profile, apps, external panel, forgot-password panels code-split inside `PublicEvents` |
| **Vendor chunking** | TanStack Query merged into `vendor-react` (fewer parallel downloads) |
| **Feed page size** | `PUBLIC_EVENTS_FEED_PAGE_SIZE = 50` (was 100) |
| **Bootstrap Icons** | Non-render-blocking load in `index.html` |

Measure after build:

```bash
cd web && npm run measure-bundle
```

**Measured (Dec 2025, local production build):** entry `index-*.js` **~259 KiB** raw (was **~319 KiB** before Phase 6 auth/CSS/BS-JS split). New lazy chunks e.g. `EventsSearchScreen` (~18 KiB), `StudentProfileHub` (~7 KiB), `ExternalPublicFeedPanel` (~6 KiB) load only when those tabs open.

## 6.2 Progressive content loading — partial

| Done | Detail |
|------|--------|
| Feed first | `useInfiniteQuery` for approved events; banners/sponsored/external categories after `!eventsLoading` |
| Tab-gated APIs | Search/settings/calendar bulk pulls only when that tab/modal is active |
| Apps social links | `school-social-accounts` only when `bottomNavActive === 'apps'` |
| Cached reads | TanStack `staleTime` from `queryStaleTimes.ts` on public feeds |

**Backlog:** Extract settings/help/liked panels from monolithic `PublicEvents.tsx`; idle-defer engagement counts for off-screen slides.

## 6.3 Public event feed — partial

| Done | Backlog |
|------|---------|
| Cursor pagination + infinite scroll (`getApproved` + `useInfiniteQuery`) | Reduce calendar-marker bulk `limit: 500` with date-scoped API |
| Search/settings bulk only on tab | Server-side search with debounce + page size |
| `PublicFeedImage` (lazy + dimensions) | Thumbnail URLs / image CDN resizing on API |
| Stable keys in feed lists | Prefetch next event detail on snap (optional) |

Backend: `GET /events/approved` supports `limit`, `cursorUpdatedAt`, `cursorId` — see `events-public.controller.ts`.

## 6.4 Core Web Vitals — guidance + partial

| Technique | Where |
|-----------|--------|
| CLS | Fixed 600×220 hero box via `PublicFeedImage` + `.inshorts-hero-img` height |
| LCP | `fetchPriority="high"` / `loading="eager"` on first hero when wired with `imagePriority` |
| TBT | Removed ~80KB Bootstrap JS from critical path on `/` |
| TTFB | Server/nginx/API — see `BACKEND_OPTIMIZATION.md` |

**Measure in production:** Lighthouse or Web Vitals on `/` (mobile + desktop). Prerender only if LCP remains feed-bound after API + image tuning.

## Verification checklist

1. Guest visit `/` — Network: no `school-admin` / `master-admin` chunks; no admin auth API calls.
2. First feed request: `GET /events/approved?limit=50` (not 500).
3. Banners load after first event page resolves.
4. `npm run build` && `npm run measure-bundle` — compare `index-*.js` and `vendor-*` vs prior deploy.