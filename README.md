# Studio

[![CI](https://github.com/cer10ai/studio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/cer10ai/studio/actions/workflows/ci.yml)
[![CodeQL](https://github.com/cer10ai/studio/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/cer10ai/studio/actions/workflows/codeql.yml)
[![Latest release](https://img.shields.io/github/v/release/cer10ai/studio?label=latest%20release)](https://github.com/cer10ai/studio/releases)
[![License: MIT](https://img.shields.io/github/license/cer10ai/studio)](LICENSE)

![cer10.ai — Explore. Discover. Create.](packages/spectrum/brand/exports/github-social-preview.png)

*Studio is the monorepo of cer10 (`cer10.ai`, `cer10.dev`): its products, the organization landing site and the shared design system.*

| Unit | What it is | Where | Status |
|------|-----------|-------|--------|
| **Motif** | AI + DAW application for music creation, analysis and experimentation. Personal-use, hosted PWA | `motif.cer10.ai` | M0 and M2 (phone melody capture) implemented |
| **site** | React landing page for the organization: icon, navigation, hero banner, links to products and services | `cer10.ai` | minimal scaffold |
| **motif-ui** | Motif components: transport, waveform, meter, piano roll | `@cer10ai/motif-ui` (library, not deployed) | implemented |
| **spectrum** | Design system: DTCG tokens (Style Dictionary → CSS, TS, Swift, Kotlin, Figma), themes, icons, inputs, dialog, brand kit; shared by the frontends | `@cer10ai/spectrum` (library, not deployed) | implemented; reference at `cer10.ai/design/` |

Design: [docs/HLD.md](docs/HLD.md) (Motif architecture, plus monorepo, caching, releases and deployment). Decisions: [docs/adr/](docs/adr). Agent guidance: [AGENTS.md](AGENTS.md).

## Layout

| Path | Contents |
|------|----------|
| `apps/motif-web/` | Motif React + TypeScript PWA (Vite), `@cer10ai/motif-web` |
| `apps/site/` | `cer10.ai` landing page (Vite + React), `@cer10ai/site` |
| `services/motif-api/` | FastAPI API: OIDC login, projects/assets/jobs, PostgreSQL models and queue (uv), `cer10ai-motif-api` |
| `services/motif-workers/` | Audio tools (pitch tracking, MIDI, sheet music, encoding) and the job runner (uv), `cer10ai-motif-workers` |
| `packages/motif-ui/` | Motif UI components, `@cer10ai/motif-ui` |
| `packages/spectrum/` | Design tokens, components and brand kit, `@cer10ai/spectrum` ([README](packages/spectrum/README.md)) |
| `infra/` | Dockerfiles, Caddyfiles (shared proxy, static apps), Docker Compose, `deploy.sh` |
| `scripts/ci/` | CI helpers (deploy planning) |
| `docs/` | HLD, ADRs, runbooks |

## Develop

```bash
pnpm install
cd services/motif-api && uv sync && cd ../..
cd services/motif-workers && uv sync && cd ../..   # needs ffmpeg on the PATH for the tests

# API (http://localhost:8000; SQLite and files under .data/)
cd services/motif-api && AUTH_DISABLED=true uv run uvicorn cer10ai_motif_api.main:get_app --factory --reload

# Worker: processes uploads (run with the same environment as the API)
cd services/motif-workers && uv run python -m cer10ai_motif_workers

# Motif web (http://localhost:5173, proxies /api and /auth to the API)
pnpm --filter @cer10ai/motif-web dev

# Landing page (http://localhost:5174; design reference at /design/)
pnpm --filter @cer10ai/site dev

# Design tokens: regenerate packages/spectrum/dist (app dev scripts and Nx do this for you)
pnpm --filter @cer10ai/spectrum build
```

Checks (Nx runs JavaScript and Python projects and caches results): `pnpm run check` runs lint, type-check, test and build everywhere; `pnpm run affected` only for what changed. CI runs the affected set. Individual targets: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

Full stack in Docker (landing page at `http://localhost:8080`, Motif at `http://motif.localhost:8080`): see [Local stack](docs/runbooks/deploy.md#local-stack).

## Monorepo workflow

Decisions: HLD ([section 5](docs/HLD.md#5-repository-cicd--development-workflow)) and ADRs [008](docs/adr/008-studio-monorepo.md) to [012](docs/adr/012-spectrum-design-tokens.md).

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
