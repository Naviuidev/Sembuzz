# Phase 10 — Security and regression validation

Performance work (Phases 4–9) must **not** weaken multi-tenant isolation, portal auth, or content visibility rules. Use this document as a **manual + scripted** regression matrix after each deploy that touches caching, nginx, media, or client data fetching.

**Environments:** Run **full** matrix on **staging** (or production with test schools only). Use **two browsers** (or normal + private) for simultaneous sessions.

---

## 1. Role map (what to exercise)

| Role | JWT `role` | Guard (backend) | Web portal path | Auth storage (web) |
|------|------------|-----------------|-----------------|---------------------|
| Super Admin | `super_admin` | `SuperAdminGuard` | `/super-admin` | `super_admin_token` |
| Platform Master Admin | `master_admin` | `MasterAdminGuard` + `PlatformMasterAdminGuard` (developer layer) | `/master-admin` (env login) | `master_admin_token` |
| School Master Admin | `school_master_admin` | `MasterAdminGuard` + `hydrateMasterAdminPayload` | `/master-admin` (school delegate) | `master_admin_token` |
| School Admin | `school_admin` | `SchoolAdminGuard` + `assertActiveSchoolAdmin` | `/school-admin` | `school_admin_token` |
| Category Admin | `category_admin` | `CategoryAdminGuard` | `/category-admin` | `category_admin_token` |
| Subcategory Admin | `subcategory_admin` | `SubCategoryAdminGuard` | `/subcategory-admin` | `subcategory_admin_token` |
| Ads Admin | `ads_admin` | `AdsAdminGuard` | `/ads-admin` | `ads_admin_token` |
| External Admin | `external_admin` | `ExternalAdminGuard` | `/external-admin` | `external_admin_token` |
| Student / Parent | `user` | `UserGuard` + `assertActiveAppUser` | `/` (public + user auth modal / app) | `user_token` |

Demo accounts (after `npm run seed:all` on non-prod): see seed summary table — password `DEFAULT_PASSWORD` in `seed-all.ts`.

**Code anchors:** `backend/src/common/auth/jwt-principal-enrichment.service.ts`, `backend/src/modules/*/guards/*.ts`, `web/src/App.tsx` (`RouteScopedAuthProviders`).

---

## 2. Automated smoke (no secrets)

From laptop or CI against **staging API**:

```bash
API_URL=https://api.sembuzz.com ./deploy/scripts/security-smoke.sh
```

Covers: anonymous **401** on admin routes, **health**, public feed shape, protected upload path not publicly aliased (when nginx Phase 9 applied), basic **CORS** preflight.

Authenticated cross-tenant tests **require** tokens — section 3 below.

---

## 3. Validation matrix

Mark **Pass / Fail / N/A** per row. Failures are **release blockers** unless documented and accepted.

### 3.1 Tenant isolation

| # | Test | Steps | Expected | Perf-related notes |
|---|------|-------|----------|-------------------|
| T1 | School A admin ≠ School B data | Log in as School Admin A. Call list endpoints (posts, students, queries). Attempt `GET`/`PATCH` with School B resource IDs (from another session). | **403/404**, never B’s rows | List queries must include `schoolId` from JWT |
| T2 | Category admin scope | Category Admin A lists events/posts; open ID from another category (curl with Bearer). | Rejected or empty | |
| T3 | Subcategory admin scope | Subcategory Admin creates event only in assigned subcategory; tamper `subCategoryId` in body | **400/403** | `events.service` binds `categoryId`/`schoolId` from admin row |
| T4 | Master admin school boundary | School Master Admin (SMA) with scoped categories: overview/posts for allowed school only; switch `schoolId` query to another school | Denied or scoped empty | Overview cache key includes **actor scope hash** (`CACHING_ARCHITECTURE.md`) |
| T5 | Student school bound | Student JWT for school A; user APIs (`/user/...`) must not return school B threads/notifications | B not visible | Mobile/web query keys include **user id** |
| T6 | Public feed school filter | `GET /events/approved?schoolId=A` vs B | Only A (or global when omitted per product rules) | Cached client keys: `public.events.approved` includes `schoolId` |
| T7 | Super Admin | Super Admin can cross schools; verify **intentional** only | Works where designed | |

### 3.2 Portal-specific authentication

| # | Test | Steps | Expected |
|---|------|-------|----------|
| A1 | Wrong portal token | Use `school_admin_token` on `GET /category-admin/...` | **401** |
| A2 | Role in JWT | Decode JWT payload; `role` matches portal | Mismatch fails guard |
| A3 | Stale token after deactivate | Deactivate school admin in DB/UI; retry API with old token | **401** (`assertActiveSchoolAdmin`) |
| A4 | Route-scoped web auth | Open `/` — Network tab: no `/super-admin/me` storm | Phase 6 providers OK |
| A5 | Separate storage keys | Log into two portals in two browsers | Tokens independent; logout one doesn’t clear other |

### 3.3 Multiple simultaneous admin sessions

| # | Test | Expected |
|---|------|----------|
| M1 | School Admin + Category Admin same machine | Both dashboards work; actions in one don’t log out the other |
| M2 | Same role, two browsers | Both sessions valid until logout/expiry |
| M3 | Logout cache eviction | Log out School Admin → pending counts / dashboard not visible to next user on **same browser** | `clearPortalQueryCaches` |

### 3.4 Category / subcategory permissions

| # | Test | Expected |
|---|------|----------|
| C1 | Category admin pending queue | Only categories assigned to admin |
| C2 | Subcategory admin | Cannot approve category-level-only actions if UI hidden |
| C3 | SMA category/subcategory allowlists | UI sections hidden per `allowedPortalSections` / category IDs |

### 3.5 Feature flags (`school_features`)

| # | Test | Steps | Expected |
|---|------|-------|----------|
| F1 | Disable messaging feature | Super Admin turns off feature for school | Student: DMs/groups **disabled** (`schoolFeature` checks in services) |
| F2 | FILTERS feature | Toggle filters visibility / `FILTERS` feature | Public `GET /events/school-filter-settings` reflects change within TTL (≤5 min) or after hard refresh |
| F3 | No full flag leak | Guest public pages | Must not expose entire `school_features` matrix (only effective public endpoints) |

### 3.6 School Master Admin `allowedPortalSections`

| # | Test | Expected |
|---|------|----------|
| S1 | Restrict sections | Super Admin / developer layer sets subset of sections | SMA UI hides other nav items (`schoolMasterAdminPortalAccess.ts`) |
| S2 | API refresh | Change sections while SMA logged in | Next API call: `hydrateMasterAdminPayload` returns new sections (JWT refresh via re-login if UI caches old nav) |
| S3 | Platform MA only routes | `GET /master-admin/developer-layer/*` as SMA | **403** (`PlatformMasterAdminGuard`) |

### 3.7 PlatformUser identity

| # | Test | Expected |
|---|------|----------|
| P1 | One email, multiple roles | Provision school admin + category admin with same `platformUserId` pattern per product rules | Login routes resolve correct role per portal |
| P2 | Email change | Admin email change flow (if used) | Old sessions invalidated or updated per design |
| P3 | Student `platformUserId` | User row links 1:1 `platformUserId` | Orphan prevention on delete cascades |

### 3.8 Account bans (students)

| # | Test | Expected |
|---|------|----------|
| B1 | Ban active student | School Admin bans student | `status: banned`; next API **401** with suspension message (`assertActiveAppUser`, `auth.service`) |
| B2 | Pending approval | Register → before approval | **401** pending message |
| B3 | Unban | Restore student | Login works again |

*(External/pipeline “banned” is a **request status**, not user ban — test partner flows in 3.14.)*

### 3.9 Permission updates

| # | Test | Expected |
|---|------|----------|
| U1 | Category assignment change | Remove subcategory from admin | Previously visible posts not manageable |
| U2 | Feature toggle | Enable/disable school feature | Behavior matches F1–F2 within cache TTL |
| U3 | Server cache invalidation | Approve event / edit school feature | Dashboard/overview not stale > TTL (`invalidateSchoolScopedServerCaches`) |

### 3.10 Student approval

| # | Test | Expected |
|---|------|----------|
| SA1 | Approve pending user | School Admin approves | `status: active`; user can log in |
| SA2 | Reject | Reject registration | Cannot log in as active user |
| SA3 | Gmail two-step | Approval + email verify link | Flow completes per `approvalEmailVerifiedAt` |

### 3.11 Public content visibility

| # | Test | Expected |
|---|------|----------|
| V1 | Published only on feed | `GET /events/approved` | Only `published` / legacy `approved` (`EVENT_PUBLIC_STATUSES`) |
| V2 | Scheduled not on feed | Event `scheduled` with future `publishAt` | **Not** in approved feed; in `/events/scheduled` when applicable |
| V3 | Draft/pending/rejected | Create pending post | **Not** on public feed or guest API |
| V4 | Blogs | `GET /public/blogs` | Approved/published only |
| V5 | After scheduled tick | Wait cron ~1 min or trigger time | Scheduled → published; appears on feed (`ScheduledPublishService`) |

### 3.12 Draft and pending restrictions (admin)

| # | Test | Expected |
|---|------|----------|
| D1 | School admin draft/schedule | Non-published states visible only in admin lists | |
| D2 | Cross-portal | Category admin sees pending queue; public cannot | |

### 3.13 Private messages

| # | Test | Expected |
|---|------|----------|
| DM1 | Inbox isolation | User A messages; User B cannot read A’s thread | `schoolId` + conversation membership |
| DM2 | Block conversation | Block | No delivery; unblock restores |
| DM3 | Feature off | Messaging disabled for school | **403** or empty per service |
| DM4 | Chat attachments URL | Attachment path under `/uploads/chat-attachments/` | Not in nginx **public** alias (Phase 9); still via API |

### 3.14 External partner requests

| # | Test | Expected |
|---|------|----------|
| E1 | External admin scope | Lists only partner’s requests | |
| E2 | School pipeline ban | Ban pipeline request | Status `banned`; no further publish |
| E3 | Public external feed | Approved external content only | |

### 3.15 Advertisement visibility

| # | Test | Expected |
|---|------|----------|
| AD1 | Active window | `GET /events/banner-ads` / `sponsored-ads` | `startAt <= now <= endAt` |
| AD2 | School targeting | Optional `schoolId` | Ads scoped correctly |
| AD3 | Admin CRUD | Ads admin ≠ other school’s ads | Tenant isolation on write |

### 3.16 Private file access

| # | Test | Expected |
|---|------|----------|
| FILE1 | `registration-docs` | Request known path without auth | **Not** served from nginx public alias; proxied/no-store (Phase 8–9) |
| FILE2 | `query-attachments` | Same | Not publicly cacheable |
| FILE3 | `chat-attachments` | Same | |
| FILE4 | Public post image | `/uploads/school-admin-post-images/...` | OK via allowlist; no directory listing |
| FILE5 | Variant URLs | `.feed.webp` alongside original | Original DB URL unchanged; fallback works (Phase 8) |

---

## 4. Performance-change regression hotspots

| Change | Security check |
|--------|----------------|
| TanStack Query `staleTime` / persist (mobile) | Logout clears user-scoped caches; switch school/user doesn’t show prior tenant feed |
| Master Admin overview TTL cache | Mutations call `invalidateSchoolOverviewCache`; SMA scope hash prevents cross-scope bleed |
| `RouteScopedAuthProviders` | Admin routes still guarded client-side; API still **401** without token |
| Nginx public `/uploads` | Spot-check FILE1–FILE3; run `security-smoke.sh` |
| nginx API `no-store` | Authenticated JSON not cached at edge (inspect response headers) |
| `DEFERRED_WORK` / image queue | Does not skip auth on upload endpoints |
| Pagination (`limit`/`cursor`) | Tenant filters unchanged in `where` clauses |

---

## 5. Suggested session plan (time-boxed)

| Block | Duration | Focus |
|-------|----------|--------|
| 1 | 15 min | Run `security-smoke.sh`; FILE1 curl |
| 2 | 45 min | School Admin + Student same school (T1, B1, SA1, V1–V3, DM1) |
| 3 | 45 min | Category + Subcategory + Ads (T2–T3, C1, AD3) |
| 4 | 30 min | Master Admin + SMA (S1–S3, T4, F1) |
| 5 | 30 min | External Admin + scheduled publish (E1–E3, V5) |
| 6 | 15 min | Two-browser portal sessions (M1–M3) |

---

## 6. Sign-off template

```
Release: ___________  Date: __________  Tester: __________
Git SHA: ___________
Phases touched: [ ] 4 cache [ ] 5 admin web [ ] 6 public web [ ] 7 mobile [ ] 8 media [ ] 9 nginx

Smoke script: Pass / Fail
Blocking failures: ___________
Approved with exceptions: ___________
```

---

## Related

- [`CACHING_ARCHITECTURE.md`](CACHING_ARCHITECTURE.md) — tenant query keys, invalidation
- [`VPS_NGINX_PM2_OPTIMIZATION.md`](VPS_NGINX_PM2_OPTIMIZATION.md) — upload allowlist
- [`MEDIA_OPTIMIZATION.md`](MEDIA_OPTIMIZATION.md) — protected vs public media
- [`PERFORMANCE_AUDIT.md`](PERFORMANCE_AUDIT.md) — risks & compatibility