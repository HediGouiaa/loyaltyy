FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.30.1 --activate
WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN pnpm install --frozen-lockfile

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN pnpm --filter @loyalty/shared build && pnpm --filter @loyalty/api db:generate && pnpm --filter @loyalty/api build

EXPOSE 3000
CMD ["node", "apps/api/dist/server.js"]
