# syntax=docker/dockerfile:1
# Build context: repository root.
FROM node:24-slim AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/motif-web/package.json apps/motif-web/
RUN pnpm install --frozen-lockfile --filter @cer10ai/motif-web...
COPY apps/motif-web apps/motif-web
RUN pnpm --filter @cer10ai/motif-web build

FROM caddy:2-alpine
COPY infra/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/motif-web/dist /srv
