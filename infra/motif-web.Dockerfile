# syntax=docker/dockerfile:1
# Build context: repository root.
FROM node:25-slim AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/motif-web/package.json apps/motif-web/
COPY packages/spectrum/package.json packages/spectrum/
COPY packages/motif-ui/package.json packages/motif-ui/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @cer10ai/motif-web...
COPY packages/spectrum packages/spectrum
COPY packages/motif-ui packages/motif-ui
COPY apps/motif-web apps/motif-web
# The `...` suffix builds workspace dependencies (spectrum tokens) first.
RUN pnpm --filter @cer10ai/motif-web... build

FROM caddy:2-alpine
COPY infra/static.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/motif-web/dist /srv
EXPOSE 8080
