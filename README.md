# Loyaltyy — Multi-Tenant Coffee Shop Loyalty Platform

A single-codebase, multi-tenant loyalty platform for coffee shops:
- **Backend (`apps/api`):** Express 5, TypeScript, Prisma, PostgreSQL (with Row-Level Security), Zod
- **Dashboard (`apps/dashboard`):** React + Vite (tablet-ready PWA, Phase 4)
- **Mobile (`apps/mobile`):** Expo + Expo Router (Platform mode & White-label mode, Phase 5+)
- **Shared (`packages/shared`):** Shared Zod schemas and TypeScript types

See [docs/PLAN.md](docs/PLAN.md) for the full architecture, data model, API list, and delivery phases, and [AGENTS.md](AGENTS.md) for engineering & security rules.

---

## Current Status: Phase 2 (Authentication, Roles & Tenant Isolation)

Implemented:
- Argon2id password hashing, JWT access tokens, and rotating hashed refresh tokens with reuse detection & family revocation
- `httpOnly` cookie + CSRF header protection for dashboard sessions; token-in-body for mobile (`SecureStore` ready)
- Email verification, password reset (via Mailpit in local dev), and in-app account deletion (`DELETE /api/v1/auth/me`)
- Role-Based Access Control (`platform_admin`, `owner`, `manager`, `cashier`, `customer`)
- Two-level tenant isolation: service-layer `shop_id` checks + PostgreSQL `FORCE ROW LEVEL SECURITY` via `withTenantContext(shopId, ...)`
- `auth`, `shops`, `staff`, and `members` modules + real PostgreSQL integration tests

### Local Setup & Verification

1. **Copy environment variables & start Docker (PostgreSQL 17 + Mailpit):**
   ```powershell
   Copy-Item .env.example .env
   docker compose -f infra/docker-compose.yml up -d --wait
   ```

2. **Install dependencies, generate Prisma client, push schema, apply RLS, and seed:**
   ```powershell
   pnpm install
   pnpm db:generate
   pnpm --filter @loyalty/api exec prisma db push
   Get-Content apps/api/prisma/rls.sql | docker exec -i loyalty_postgres psql -U loyalty_owner -d loyalty_db
   pnpm db:seed
   ```

   Seeded demo accounts (password: `Password123!`):
   - `admin@loyalty.local` (`platform_admin`)
   - `owner@arabica.local` (`owner` of `arabica-house`)
   - `owner@roastlab.local` (`owner` of `roast-lab`)
   - `customer@loyalty.local` (`customer` with memberships in both shops)

3. **Run lint, typecheck, build, and integration tests:**
   ```powershell
   pnpm lint
   pnpm typecheck
   pnpm build
   pnpm test
   ```

4. **Start the API server:**
   ```powershell
   pnpm dev:api
   ```
   Mailpit web UI (for verification/invite emails in dev): `http://localhost:8025`
