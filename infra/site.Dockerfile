# syntax=docker/dockerfile:1
# Build context: repository root.
FROM node:24-slim AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/site/package.json apps/site/
COPY packages/spectrum/package.json packages/spectrum/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @cer10ai/site...
COPY packages/spectrum packages/spectrum
COPY apps/site apps/site
RUN pnpm --filter @cer10ai/site build

FROM caddy:2-alpine
COPY infra/static.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/site/dist /srv
EXPOSE 8080
