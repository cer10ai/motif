# Studio

*Studio is the monorepo of cer10 (`cer10.ai`, `cer10.dev`): its products, the organization landing site and the shared design system.*

| Unit | What it is | Where | Status |
|------|-----------|-------|--------|
| **Motif** | AI + DAW application for music creation, analysis and experimentation. Personal-use, hosted PWA | `motif.cer10.ai` | M0 scaffolded |
| **site** | React landing page for the organization: icon, navigation, hero banner, links to products and services | `cer10.ai` | minimal scaffold |
| **spectrum** | UX design system and brand assets, shared by the frontends | `@cer10ai/spectrum` (library, not deployed) | minimal scaffold |

Design: [docs/HLD.md](docs/HLD.md) (Motif architecture, plus monorepo, caching, releases and deployment). Decisions: [docs/adr/](docs/adr). Agent guidance: [AGENTS.md](AGENTS.md).

## Layout

| Path | Contents |
|------|----------|
| `apps/motif-web/` | Motif React + TypeScript PWA (Vite), `@cer10ai/motif-web` |
| `apps/site/` | `cer10.ai` landing page (Vite + React), `@cer10ai/site` |
| `services/motif-api/` | FastAPI API with OIDC login (uv), `cer10ai-motif-api` |
| `packages/spectrum/` | Design system and brand assets, `@cer10ai/spectrum` |
| `infra/` | Dockerfiles, Caddyfiles (shared proxy, static apps), Docker Compose, `deploy.sh` |
| `scripts/ci/` | CI helpers (deploy planning) |
| `docs/` | HLD, ADRs, runbooks |

## Develop

```bash
pnpm install
cd services/motif-api && uv sync && cd ../..

# API (http://localhost:8000)
cd services/motif-api && AUTH_DISABLED=true uv run uvicorn cer10ai_motif_api.main:get_app --factory --reload

# Motif web (http://localhost:5173, proxies /api and /auth to the API)
pnpm --filter @cer10ai/motif-web dev

# Landing page (http://localhost:5174)
pnpm --filter @cer10ai/site dev
```

Checks (Nx runs JavaScript and Python projects and caches results): `pnpm run check` runs lint, type-check, test and build everywhere; `pnpm run affected` only for what changed. CI runs the affected set. Individual targets: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

Full stack in Docker (landing page at `http://localhost:8080`, Motif at `http://motif.localhost:8080`): see [Local stack](docs/runbooks/deploy.md#local-stack).

## Monorepo workflow

Decisions: HLD ([section 5](docs/HLD.md#5-repository-cicd--development-workflow)) and ADRs [008](docs/adr/008-studio-monorepo.md) to [011](docs/adr/011-deploy-pipeline-and-shared-proxy.md).

| Topic | Approach |
|-------|----------|
| Branches | Feature PRs squash into `develop`; `develop` merges into `main` with a merge commit. Only `main` deploys (production only; no staging) |
| Build caching | Nx affected builds: PRs, `develop` and `main` lint, test and build only changed projects and their dependents. Task cache via `actions/cache`; uv, pnpm and Docker layer caches stay. Nightly full run without cache |
| Versions | Independent semver per component with Conventional Commits and Release Please. Tags like `motif-api-v0.2.0`; images tagged `:<version>` and `:sha-<git>` |
| Deploys | A release of a deployable (or a library it depends on) builds that image and updates only that service's version on the server; failed health checks roll back |

Commit format (also enforced on PR titles): `feat(motif-api): add health detail`, `fix(spectrum): button focus ring`.

Workflows: [ci.yml](.github/workflows/ci.yml), [release.yml](.github/workflows/release.yml), [pr-title.yml](.github/workflows/pr-title.yml). One-time GitHub setup (branch protection, `RELEASE_PLEASE_TOKEN`, environment secrets) is in the [runbook](docs/runbooks/deploy.md#4-github-setup).

## Deploy

See [docs/runbooks/deploy.md](docs/runbooks/deploy.md).
