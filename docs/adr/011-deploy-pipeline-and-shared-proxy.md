# ADR-011: Deploy pipeline and shared proxy

**Status:** Accepted  
**Date:** 2026-11-30

## Context

Merges to `main` must deploy only the applications and services that changed, at the right versions, and the single VPS must serve both `cer10.ai` and `motif.cer10.ai`. Today one tag builds every image and `motif-proxy` bundles Caddy into the Motif web image for a single hostname.

## Decision

**Deploy set.** After a Release Please release (or a manual `all` run), deploy the released deployables plus the Nx dependents of any released library (`scripts/ci/deploy-plan.mjs`). Libraries never deploy on their own.

**Per-service versions.** Replace the single `TAG` with `MOTIF_API_TAG`, `MOTIF_WEB_TAG`, `SITE_TAG`, kept in `/home/deploy/studio/versions.env` on the server. `infra/deploy.sh` updates only the entries in the deploy set and saves `versions.env.prev`.

**Rollout.** Over SSH: `docker compose pull` and `up -d --wait` for the changed services, backends first, then web apps, then the proxy plus a Caddy reload. API changes stay backward compatible with the previous web build. Any failure (including a failed healthcheck) restores `versions.env.prev`.

**Environments.** `develop` publishes `sha-<git>` images but does not deploy; there is no staging environment, to stay within budget. Production deploys remain behind the `production` environment approval and a serialized `concurrency` group.

**Shared proxy.** A standalone `proxy` service (`caddy:2-alpine` with `infra/Caddyfile` mounted) owns ports 80/443 and routes by hostname: `cer10.ai` to `site`, `motif.cer10.ai` to `motif-web` and `/api`, `/auth` to `motif-api`. `site` and `motif-web` are static-file images on port 8080. Headers and CSP are per site block; the microphone permission applies to `motif.cer10.ai` only; the `motif_session` cookie stays host-only. This replaces `motif-proxy`.

## Alternatives

- **Deploy everything on every release:** simple, but restarts unchanged services and loses per-component rollback.
- **Landing page on a free static host:** removes a service from the VPS and is a valid option; the Compose approach keeps hosting in one place.
- **Kubernetes or a PaaS:** more capable, but out of scope for one small VPS and the budget.

## Consequences and follow-up

The `proxy` and `site` services were added to the Compose stack with approval; they add no recurring cost on the existing VPS. Reassess if a second server or a staging environment is added. Compose now requires every service tag to be set, so the first deploy must publish all three images (run the Release workflow manually with `all`; see the [deploy runbook](../runbooks/deploy.md)).
