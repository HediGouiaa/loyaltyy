# Multi-Tenant Coffee Shop Loyalty Platform — Implementation Plan

## 1. Architecture Overview

### 1.1 Monorepo Structure (pnpm workspaces + TypeScript)
```text
apps/
  api/            # Express 5, Prisma, PostgreSQL (with RLS), Zod, OpenAPI
  dashboard/      # React + Vite + TypeScript (responsive, tablet-installable PWA)
  mobile/         # Expo (React Native), Expo Router, EAS Build (Platform + White-label)
packages/
  shared/         # Shared Zod schemas, TypeScript types, API client, i18n keys
tenants/          # Per-shop white-label configs (tenants/<slug>/config.json + assets)
infra/            # Docker Compose (dev & prod), Caddyfile, backup/restore scripts
docs/             # PLAN.md, DEPLOY.md, NEW_SHOP.md, STORE_RELEASE.md
```

### 1.2 Backend Architecture (`apps/api`)
- **Framework:** Express 5 with TypeScript, `helmet`, strict `cors`, `express-rate-limit`, structured JSON logger (e.g., `pino` with redaction of `authorization`, `cookie`, `password`, `token`).
- **Layering:** Strict separation per domain module:
  `routes` (validation + auth middleware) → `controllers` (HTTP req/res mapping) → `services` (business rules, transactions, tenant checks) → `repositories` (Prisma / SQL queries).
- **Domains:** `auth`, `shops`, `staff`, `members`, `loyalty`, `rewards`, `products`, `promotions`, `news`, `events`, `notifications`, `audit`.
- **API Prefix & Envelope:** All endpoints under `/api/v1`, documented with OpenAPI 3.1 (generated from Zod schemas or spec + Swagger UI in dev).
  - Success: `{ "success": true, "data": ..., "meta"?: ... }`
  - Error: `{ "success": false, "error": { "code": "...", "message": "...", "details"?: ... } }`
- **Multi-Tenant Isolation (Defense in Depth):**
  1. **Service layer:** Every query/mutation takes `shopId` from authenticated context (staff JWT/session or customer's explicit shop membership).
  2. **PostgreSQL Row-Level Security (RLS):** Every shop-owned table has RLS enabled and forced (`ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`). Before executing queries, the API sets `SET LOCAL app.current_shop_id = '<uuid>'` (and/or `app.current_user_id`, `app.current_role`) inside a transaction/connection wrapper.
  3. **Non-privileged DB role:** Migrations run as a schema-owner role; the runtime API connects as an unprivileged `app_user` role that does **not** own tables and does **not** have `BYPASSRLS` or `SUPERUSER`.

### 1.3 Authentication & Token Strategy
- **Passwords:** Argon2id (`argon2`).
- **Access Token:** Short-lived JWT (e.g., 15 min) signed with asymmetric or strong secret, carrying `sub` (userId), `role`, and `shopId` (for staff/dashboard context).
- **Refresh Token:** Opaque cryptographically random token, stored as SHA-256 hash in `refresh_tokens` with `family_id`, `expires_at`, `revoked_at`, `replaced_by_id`.
  - **Rotation & Reuse Detection:** Presenting a valid refresh token issues a new pair and marks the old one replaced. Presenting an already-used/revoked token revokes the entire token family immediately.
- **Client Storage:**
  - **Mobile (`apps/mobile`):** `expo-secure-store` for access + refresh tokens.
  - **Dashboard (`apps/dashboard`):** Access token in memory; refresh token in `httpOnly`, `Secure`, `SameSite=Lax` (or `Strict`) cookie scoped to `/api/v1/auth`, protected by a double-submit or custom-header CSRF check.

### 1.4 Mobile App Modes (`apps/mobile`)
- **Single codebase** using Expo + Expo Router + `expo-localization` + `i18next` (EN, FR, AR with `I18nManager` RTL support).
- **Build-time configuration** via `APP_VARIANT` / `TENANT_SLUG` in `app.config.ts`:
  - **Platform mode (`TENANT_SLUG` unset):** Customer can browse/search shops or scan a shop's onboarding QR code, and switch between shops they belong to.
  - **White-label mode (`TENANT_SLUG=<slug>`):** Reads `tenants/<slug>/config.json` and assets (`icon.png`, `splash.png`, colors, `bundleIdentifier`, `package`, `eas.projectId`). Locks the app to that single `shop_id` so it ships under the shop's own Apple Developer / Google Play Console accounts (compliant with Apple Guideline 4.2.6).

---

## 2. Data Model (PostgreSQL + Prisma)

Every shop-owned table includes `shop_id UUID NOT NULL REFERENCES shops(id)`.

### Core & Auth
- `users`: `id`, `email` (unique), `password_hash`, `full_name`, `locale` (`en`|`fr`|`ar`), `email_verified_at`, `platform_role` (`platform_admin` | `null`), `deleted_at`, `created_at`, `updated_at`
- `refresh_tokens`: `id`, `user_id`, `family_id`, `token_hash` (unique), `expires_at`, `revoked_at`, `replaced_by_id`, `created_at`
- `email_verification_tokens`: `id`, `user_id`, `token_hash`, `expires_at`, `used_at`
- `password_reset_tokens`: `id`, `user_id`, `token_hash`, `expires_at`, `used_at`

### Tenancy & Staff
- `shops`: `id`, `slug` (unique), `name`, `status` (`active` | `suspended`), `logo_url`, `primary_color`, `secondary_color`, `points_per_visit` / `points_rule_json`, `tier_thresholds_json`, `created_at`, `updated_at`
- `shop_staff`: `id`, `shop_id`, `user_id`, `role` (`owner` | `manager` | `cashier`), `invited_by`, `created_at` (unique `(shop_id, user_id)`)
- `staff_invitations`: `id`, `shop_id`, `email`, `role`, `token_hash`, `expires_at`, `accepted_at`, `created_by`

### Loyalty & Transactions
- `memberships`: `id`, `shop_id`, `user_id`, `points_balance` (`INT >= 0`), `lifetime_points`, `tier` (`bronze`|`silver`|`gold` or configurable), `created_at`, `updated_at` (unique `(shop_id, user_id)`)
- `points_ledger`: *(append-only)* `id`, `shop_id`, `membership_id`, `delta` (`INT`, positive or negative), `balance_after` (`INT >= 0`), `type` (`earn` | `redeem` | `manual_adjust`), `reason`, `reward_id` (nullable), `staff_user_id` (nullable), `idempotency_key`, `created_at` (unique `(shop_id, idempotency_key)`)
- `qr_tokens`: `id`, `shop_id`, `membership_id`, `type` (`earn` | `redeem`), `reward_id` (nullable), `jti` (unique), `expires_at` (~60s), `used_at` (nullable), `created_at`
- `rewards`: `id`, `shop_id`, `title`, `description`, `points_cost`, `image_url`, `is_active`, `stock` (nullable), `created_at`, `updated_at`

### Content & Engagement
- `products`: `id`, `shop_id`, `name`, `description`, `category`, `price_display`, `image_url`, `is_available`, `created_at`, `updated_at`
- `promotions`: `id`, `shop_id`, `title`, `description`, `image_url`, `starts_at`, `ends_at`, `is_active`, `created_at`
- `news`: `id`, `shop_id`, `title`, `body`, `image_url`, `published_at`, `created_at`
- `events`: `id`, `shop_id`, `title`, `description`, `image_url`, `location`, `starts_at`, `capacity`, `created_at`
- `event_registrations`: `id`, `shop_id`, `event_id`, `membership_id`, `created_at` (unique `(event_id, membership_id)`)

### Notifications & Audit
- `push_tokens`: `id`, `user_id`, `expo_push_token`, `platform` (`ios`|`android`), `opt_in`, `updated_at`
- `notifications`: `id`, `shop_id`, `title`, `body`, `sent_by`, `recipient_count`, `created_at`
- `audit_logs`: `id`, `shop_id` (nullable for platform actions), `actor_user_id`, `actor_role`, `action`, `target_type`, `target_id`, `metadata_json`, `ip_address`, `created_at`

### Critical Transaction Rules
- **Earn:** Validate signed QR token (`type=earn`, not expired, `used_at IS NULL`), mark `used_at = NOW()`, check `(shop_id, idempotency_key)`, update `memberships.points_balance += delta`, insert `points_ledger` row — all in one DB transaction.
- **Redeem:** Validate signed QR token (`type=redeem`, not expired, `used_at IS NULL`), `SELECT ... FROM memberships WHERE id = $1 FOR UPDATE` to lock the row, verify `points_balance >= reward.points_cost`, mark `used_at = NOW()`, insert `points_ledger` (`delta = -cost`), update `points_balance`, all in one DB transaction.

---

## 3. API Endpoints (`/api/v1`)

| Module | Endpoints | Auth / Roles |
| :--- | :--- | :--- |
| **Health** | `GET /health`, `GET /health/ready` | Public |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/verify-email`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`, `DELETE /auth/me` | Public / Authenticated |
| **Shops (Platform & Public)** | `GET /shops` (list active shops for platform mode), `GET /shops/:slug`, `POST /admin/shops` (create + owner invite), `PATCH /admin/shops/:id` (branding/suspend) | Public (read active) / `platform_admin` |
| **Shop Settings & Stats** | `GET /shop/settings`, `PATCH /shop/settings` (points rules, tiers, branding), `GET /shop/stats` | `owner`, `manager` |
| **Staff** | `GET /staff`, `POST /staff/invite`, `POST /staff/accept-invite`, `PATCH /staff/:id/role`, `DELETE /staff/:id` | `owner` (invite/manage), Public (accept-invite with token) |
| **Members** | `POST /members/join` (join shop in platform mode), `GET /members`, `GET /members/:id`, `GET /members/:id/ledger`, `POST /members/:id/adjust` (reason required) | `customer` (join), `owner`/`manager` (list/adjust) |
| **Loyalty & QR** | `GET /loyalty/card`, `GET /loyalty/history`, `POST /loyalty/qr/earn`, `POST /loyalty/qr/redeem`, `POST /loyalty/scan/earn`, `POST /loyalty/scan/redeem` | `customer` (card, history, generate QR), `cashier`/`manager`/`owner` (scan) |
| **Rewards** | `GET /rewards`, `POST /rewards`, `PATCH /rewards/:id`, `DELETE /rewards/:id` | `customer`/Public (read), `owner`/`manager` (write) |
| **Products** | `GET /products`, `POST /products`, `PATCH /products/:id`, `DELETE /products/:id` | `customer`/Public (read), `owner`/`manager` (write) |
| **Promotions** | `GET /promotions`, `POST /promotions`, `PATCH /promotions/:id`, `DELETE /promotions/:id` | `customer`/Public (read), `owner`/`manager` (write) |
| **News** | `GET /news`, `POST /news`, `PATCH /news/:id`, `DELETE /news/:id` | `customer`/Public (read), `owner`/`manager` (write) |
| **Events** | `GET /events`, `POST /events`, `PATCH /events/:id`, `DELETE /events/:id`, `POST /events/:id/register`, `DELETE /events/:id/register` | `customer` (read/register), `owner`/`manager` (write) |
| **Notifications** | `POST /notifications/push-token`, `PATCH /notifications/opt-in`, `POST /notifications/send`, `GET /notifications` | `customer` (token/opt-in), `owner`/`manager` (send/history) |
| **Uploads** | `POST /uploads/image` (MIME + size validated) | `owner`, `manager`, `platform_admin` |
| **Audit** | `GET /audit` | `owner`, `platform_admin` |

---

## 4. Screens

### 4.1 Mobile App (`apps/mobile`)
1. **Onboarding / Shop Picker** *(Platform mode only)*: Search/list shops, scan shop QR code, switch active shop.
2. **Auth**: Login, Register, Email Verification prompt, Forgot/Reset Password.
3. **Home / Loyalty Card**: Shop branding header, points balance, current tier badge, progress bar to next tier, quick "Earn Points" QR button.
4. **Earn QR Modal/Screen**: Short-lived (~60s) countdown QR code + auto-refresh option.
5. **Rewards**: List of available rewards, points required, tap to generate Redemption QR code.
6. **History**: Chronological append-only points ledger (earned, redeemed, manual adjustments).
7. **Explore / Content**: Tabs or sections for Products, Promotions, News, and Events (with one-tap RSVP/sign-up).
8. **Profile & Settings**: Language switcher (English, French, Arabic RTL), Push notification opt-in toggle, Change password, **Delete Account** (in-app confirmation).

### 4.2 Web Dashboard (`apps/dashboard`)
1. **Auth**: Login, Accept Staff Invitation, Forgot/Reset Password.
2. **Cashier Scanner** *(default landing for `cashier`)*: Live camera QR scanner to award points or confirm reward redemption, instant feedback + recent scans.
3. **Overview / Statistics**: New members, visits, points issued vs redeemed, date range filter.
4. **Members**: Searchable member list, member detail + ledger history, manual points adjustment modal (reason required).
5. **Catalog & Content**: CRUD + image upload for Products, Rewards, Promotions, News, Events (with attendee list).
6. **Loyalty Rules**: Configure points earning rules and tier thresholds.
7. **Staff Management** *(owner only)*: Invite staff (`cashier`/`manager`), change roles, remove staff.
8. **Push Notifications**: Compose and send push notification to opted-in shop members + send log.
9. **Audit Log** *(owner)*: Filterable log of staff actions, adjustments, and config changes.
10. **Platform Admin Console** *(platform_admin)*: Create shop + owner invitation, suspend/activate shop, edit shop branding.

---

## 5. Delivery Phases

1. **Phase 1 — Monorepo, Database Schema, Docker, CI** (`phase-1-foundation`)
   - pnpm workspace, TypeScript configs, `packages/shared`, `apps/api` skeleton, Prisma schema + initial migration + non-owner DB role + RLS setup, Docker Compose (Postgres + API), seed script (2 demo shops), GitHub Actions CI (lint, typecheck, test, build, audit, secret scan).
2. **Phase 2 — Authentication, Roles, Tenant Isolation & Tests** (`phase-2-auth-rls`)
   - Argon2id, JWT access + rotating hashed refresh tokens with reuse detection, httpOnly cookie + CSRF for dashboard, email verification & password reset, RBAC middleware, PostgreSQL RLS enforcement, integration tests against real Postgres (cross-tenant isolation, role enforcement, token reuse/expiry).
3. **Phase 3 — Loyalty Engine: Ledger, QR, Rewards** (`phase-3-loyalty`)
   - Signed single-use 60s QR tokens, idempotent earn/redeem transactions, `FOR UPDATE` row locking on redemption, append-only ledger, manual adjustments, rewards CRUD, integration tests (concurrent redemptions cannot overspend, reused/expired QR rejected).
4. **Phase 4 — Web Dashboard** (`phase-4-dashboard`)
   - React + Vite + PWA manifest, auth + CSRF, cashier camera QR scanner, stats, members & adjustments, rewards/rules, staff management, audit log, platform admin console.
5. **Phase 5 — Mobile App (Platform Mode)** (`phase-5-mobile`)
   - Expo + Expo Router, SecureStore auth, shop picker + QR shop onboarding, loyalty card, earn/redeem QR, history, FR/AR(RTL)/EN i18n, in-app account deletion.
6. **Phase 6 — Content & Push Notifications** (`phase-6-content-push`)
   - Products, promotions, news, events + registration, image upload validation, Expo push notifications (opt-in + dashboard sender), wired into both dashboard and mobile.
7. **Phase 7 — White-Label Builds with Two Demo Shops** (`phase-7-whitelabel`)
   - `tenants/<slug>/` structure, `pnpm tenant:create <slug>` generator, `app.config.ts` switching between platform and white-label mode, two demo shops configured and verified.
8. **Phase 8 — Security Review, Deployment, Documentation** (`phase-8-deploy-docs`)
   - Production Docker Compose + Caddyfile (auto HTTPS), off-server backup & tested restore script, error monitoring, `docs/DEPLOY.md`, `docs/NEW_SHOP.md`, `docs/STORE_RELEASE.md`, final security checklist.

---

## 6. Architectural Decisions (Confirmed)

1. **Package manager (`pnpm`):** Enable via Corepack (or global `pnpm`) and pin `packageManager` in root `package.json`.
2. **Points earning rule (v1):** Configurable per shop via `points_rule_json` — supports both fixed points per visit (default, e.g., 10 pts/scan) and points per purchase amount/item entered by the cashier.
3. **Email delivery:** Mailpit in local Docker Compose; standard SMTP (`nodemailer`) in production so any provider (Resend, Postmark, Brevo, SES) works via env vars.
4. **Image uploads:** Storage abstraction defaulting to local/Docker volume disk served behind Caddy in v1, with MIME/size validation.
5. **Git workflow:** Initial commit of `antigravity-prompt.md`, `AGENTS.md`, and `docs/PLAN.md` on `main`, then branch `phase-1-foundation` for Phase 1.
