# Loyaltyy — Multi-Tenant Coffee Shop Loyalty Platform

A single-codebase, multi-tenant loyalty platform for coffee shops:
- **Backend (`apps/api`):** Express 5, TypeScript, Prisma, PostgreSQL (with Row-Level Security), Zod
- **Dashboard (`apps/dashboard`):** React + Vite (tablet-ready PWA, Phase 4)
- **Mobile (`apps/mobile`):** Expo + Expo Router (Platform mode & White-label mode, Phase 5+)
- **Shared (`packages/shared`):** Shared Zod schemas and TypeScript types

See [docs/PLAN.md](docs/PLAN.md) for the full architecture, data model, API list, and delivery phases, and [AGENTS.md](AGENTS.md) for engineering & security rules.

---

## Phase 1: Foundation (Current)

### Prerequisites
- Node.js `>= 22`
- pnpm `>= 10` (`npm install -g pnpm`)
- Docker Desktop (for local PostgreSQL 17 & Mailpit)

### Local Setup & Verification

1. **Copy environment variables:**
   ```bash
   cp .env.example .env
   ```

2. **Start PostgreSQL & Mailpit:**
   ```bash
   docker compose -f infra/docker-compose.yml up -d
   ```

3. **Install dependencies & generate Prisma client:**
   ```bash
   pnpm install
   pnpm db:generate
   ```

4. **Push schema, apply RLS policies, and seed 2 demo shops:**
   ```bash
   pnpm --filter @loyalty/api exec prisma db push
   docker exec -i loyalty_postgres psql -U loyalty_owner -d loyalty_db < apps/api/prisma/rls.sql
   pnpm db:seed
   ```

5. **Run lint, typecheck, build, and tests:**
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm build
   pnpm test
   ```

6. **Start the API server:**
   ```bash
   pnpm dev:api
   ```
   Verify health endpoint: `GET http://localhost:3000/api/v1/health` and `GET http://localhost:3000/api/v1/health/ready`.
