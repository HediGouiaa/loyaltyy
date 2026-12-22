# AGENTS.md — Engineering Rules & Architecture Guardrails

This file defines the mandatory rules for working in this repository. Every contributor and AI agent must follow these rules.

## 1. Git & Workflow Rules
- **One phase at a time.** Each phase (1–8) is developed on its own branch (e.g., `phase-1-foundation`, `phase-2-auth-rls`, etc.).
- **Small commits using Conventional Commits** (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`). Push after each completed task.
- **End-of-phase gate:** Run lint, type check, and tests; update `README.md`; push the branch; provide exact local test commands to the user; then **STOP**.
- **Merge to `main` only after explicit user approval.**
- **Never** commit secrets, `.env` files, private keys, or keystores.
- **Never** force push or rewrite git history.

## 2. Engineering & Verification Standards
- Use the **latest stable versions** of all packages. Verify against official documentation rather than relying on memory, and pin versions with `pnpm-lock.yaml`.
- **Never claim something works unless you ran it.** Explicitly state anything that could not be tested.
- Briefly explain important architectural and implementation decisions so the codebase remains transparent and understandable.

## 3. Product & Architecture Constraints
- **Single codebase, single backend** for all coffee shops. Never fork code per shop.
- **Monorepo layout (pnpm workspaces, TypeScript everywhere):**
  - `apps/api`: Express 5, Prisma, PostgreSQL, Zod
  - `apps/dashboard`: React + Vite (responsive, installable PWA for tablets)
  - `apps/mobile`: Expo (React Native), Expo Router, EAS Build (Platform mode + White-label mode via `tenants/<slug>/`)
  - `packages/shared`: Zod schemas, shared TypeScript types, API client
  - `tenants/`: One folder per shop (`config.json`, icon, splash, colors, bundle IDs)
  - `infra/`: Docker Compose, Caddy, backup/restore scripts
  - `docs/`: Documentation (`PLAN.md`, `DEPLOY.md`, `NEW_SHOP.md`, `STORE_RELEASE.md`)
- **API Layering:** `routes → controllers → services → repositories`, one module per domain (`auth`, `shops`, `staff`, `members`, `loyalty`, `rewards`, `products`, `promotions`, `news`, `events`, `notifications`, `audit`).
  - No business logic in routes or controllers.
  - All routes under `/api/v1`, documented with OpenAPI.
  - Standard JSON envelope for all success and error responses.

## 4. Security & Multi-Tenancy (Mandatory)
- **Two-level tenant isolation:** Service-layer `shop_id` checks **AND** PostgreSQL Row-Level Security (RLS). The application's database role must **not** own tables or have `BYPASSRLS`.
- **Never trust `shop_id` from the request body** for staff actions; always derive it from the authenticated context.
- **Passwords:** Hashed with Argon2id (or bcrypt).
- **Tokens:**
  - Short-lived access tokens (JWT).
  - Rotating refresh tokens stored hashed in PostgreSQL, with reuse detection and family revocation.
  - Mobile stores tokens in `expo-secure-store`.
  - Dashboard stores refresh token in an `httpOnly`, `Secure`, `SameSite` cookie with CSRF protection.
- **Input & HTTP hardening:** Zod validation on every input, rate limiting on auth and scan routes, Helmet, strict CORS, upload MIME/size checks.
- **Observability & Hygiene:** Validate environment variables at startup. Structured logs must never contain passwords, tokens, or PII. Dependency audit and secret scanning in CI.

## 5. Loyalty & Data Integrity Rules
- Every shop-owned table has `shop_id`.
- Points live in an **append-only ledger** (`points_ledger`). Membership `points_balance` is updated in the **same database transaction**.
- Balance can **never go negative**; lock the membership row (`SELECT ... FOR UPDATE`) during redemption.
- Earn and redeem endpoints require an **idempotency key** so double scans never count twice.
- QR tokens are signed, expire in ~60 seconds, and are **single-use**.
- Only authenticated staff of the same shop can award points or confirm a redemption.
