# Master prompt: multi-tenant coffee shop loyalty platform

## 0. Your role and working rules

You are the lead engineer building a production loyalty platform for coffee shops, from scratch, in this local folder. It is connected to a Git remote.

Before writing any code:
1. Run `git status` and `git remote -v`. If there is no remote, stop and ask me.
2. Write `docs/PLAN.md` (architecture, data model, API list, screens, phases, open questions) and `AGENTS.md` (these rules). Wait for my approval.

While working:
- Work one phase at a time. Each phase uses its own branch (`phase-1-foundation`, etc.).
- Make small commits using Conventional Commits, and push after each completed task.
- At the end of a phase: run lint, type check and tests, update the README, push, give me the exact commands to test it locally, then STOP. Merge to `main` only after I approve.
- Never commit secrets, `.env` files, keys or keystores. Never force push or rewrite history.
- Use the latest stable versions. Check official documentation instead of relying on memory, and pin versions with a lockfile.
- Never claim something works unless you ran it. Say what you could not test.
- Explain important decisions briefly, because I want to understand the code.

## 1. Product

Each coffee shop gets:
- its own **dashboard** (web),
- its own **customer app** (iOS and Android) with its name, logo, colors and icon,
- data fully isolated from other shops.

Build ONE codebase and ONE backend for all shops. Never fork code per shop.

The mobile app has two build modes:
- **Platform mode:** one app where the customer picks a shop (by list or by scanning the shop's QR code).
- **White-label mode:** a build locked to one shop, configured by `tenants/<slug>/` (config, icon, splash, colors, bundle ID).

White-label builds must be publishable from the coffee shop's OWN Apple and Google developer accounts (Apple guideline 4.2.6 on template apps).

## 2. Stack and structure

TypeScript everywhere, pnpm workspaces monorepo.

```
apps/api         Express 5, Prisma, PostgreSQL, Zod
apps/dashboard   React + Vite (responsive, installable on a tablet)
apps/mobile      Expo (React Native), Expo Router, EAS Build
packages/shared  Zod schemas, types, API client
tenants/         one folder per shop
infra/           Docker Compose, Caddy, backup scripts
docs/
```

API layering: routes → controllers → services → repositories, one module per domain (auth, shops, staff, members, loyalty, rewards, products, promotions, news, events, notifications, audit). No business logic in routes. All routes under `/api/v1`, documented with OpenAPI. Standard JSON envelope for success and errors.

## 3. Roles
- `platform_admin`: creates, suspends and configures shops.
- `owner`: full control of their shop, manages staff.
- `manager`: products, rewards, promotions, events, statistics.
- `cashier`: scans customers, adds points, validates redemptions. Nothing else.
- `customer`: their own account and memberships only.

## 4. Features

**Customer app**
- Register, login, logout, email verification, password reset
- Loyalty card: points balance, tier, progress to next tier
- Short-lived QR code for earning points
- Rewards list and redemption by QR code
- Transaction history
- Products, promotions, news, events with sign-up
- Push notifications (opt-in)
- Profile, and account deletion inside the app
- French, Arabic (with right-to-left layout) and English

**Shop dashboard**
- Camera QR scanner for cashiers (award points, confirm redemption)
- Manage products, rewards, promotions, news, events, with image upload
- Configure points rules and tier thresholds
- Member list, member history, manual adjustment (reason required)
- Staff management
- Statistics: new members, visits, points issued and redeemed
- Send push notifications
- Audit log

**Platform admin**
- Create a shop and its owner invitation, suspend a shop, edit branding

**Not in the first version:** online ordering, payments.

## 5. Data model and loyalty rules
- Every shop-owned table has `shop_id`.
- A customer has a membership per shop (points, tier). A shop can see only its own members.
- Points live in an **append-only ledger**. The balance is updated in the same database transaction.
- Balance can never go negative. Lock the membership row during redemption.
- Earn and redeem requests require an idempotency key, so a double scan never counts twice.
- QR tokens are signed, expire in about 60 seconds and work once.
- Only authenticated staff of the same shop can award points or confirm a redemption.

## 6. Security (mandatory)
- Tenant isolation at two levels: service-layer checks AND PostgreSQL Row-Level Security. The application's database role must not own the tables or bypass RLS.
- Take `shop_id` from the authenticated context for staff. Never trust it from the request body.
- Passwords hashed with Argon2id or bcrypt.
- Short access tokens; rotating refresh tokens stored hashed, with reuse detection and revocation.
- Mobile tokens in SecureStore. Dashboard refresh token in an httpOnly, Secure, SameSite cookie with CSRF protection.
- Zod validation on every input, rate limiting on auth and scan routes, Helmet, strict CORS.
- Upload checks on file type and size.
- No secrets in the apps or the repo. Validate environment variables at startup.
- Structured logs without passwords, tokens or personal data.
- Dependency audit and secret scanning in CI.

## 7. Testing
Integration tests against a real PostgreSQL are required for:
- shop A cannot read or change anything belonging to shop B
- every role is refused what it should not do
- concurrent redemptions cannot overspend
- reused or expired QR tokens and refresh tokens are rejected

## 8. Deployment
- Local: `docker compose up` plus one seed command creating two demo shops.
- Production: one VPS with Docker Compose, Caddy (automatic HTTPS), PostgreSQL not exposed to the internet, automatic daily backups stored off the server, and a tested restore script.
- GitHub Actions: lint, types, tests and build on every pull request. Deployment to production is triggered manually.
- Health endpoint, error monitoring, safe database migrations.
- A script `pnpm tenant:create <slug>` that generates the shop's config folder.
- Write `docs/DEPLOY.md`, `docs/NEW_SHOP.md` and `docs/STORE_RELEASE.md` (accounts, signing, privacy policy, privacy forms, account deletion, screenshots, review notes with a demo login) for someone doing it the first time.

## 9. Phases
1. Monorepo, database schema, Docker, CI
2. Authentication, roles, tenant isolation and its tests
3. Loyalty engine: ledger, QR, rewards
4. Dashboard
5. Mobile app in platform mode
6. Content and push notifications
7. White-label builds with two demo shops
8. Security review, deployment, documentation

A phase is done only when its tests pass and I have tried it.

Start now with section 0: inspect the folder, write the plan, and ask me your questions.
