# AGENTS.md

Guidance for AI coding agents working in this repository. Humans: see [README.md](README.md) and [docs/HLD.md](docs/HLD.md).

## Project

**Motif** (product of the cer10 org; GitHub repo `cer10ai/motif`, domains `cer10.ai` / `cer10.dev`) is a **personal-use**, hosted web app (installable PWA, used from a phone and a desktop browser) that combines AI with DAWs (Ableton Live) for music creation, analysis and experimentation. The key use case is: record a melody on the phone → transcribe → export MIDI, audio and PDF sheet music → import into Ableton later from the desktop.

**Status:** Milestone 0 (foundation) is scaffolded: monorepo, CI, Docker Compose, OIDC login, installable PWA shell. The architecture is defined in [docs/HLD.md](docs/HLD.md); code is built incrementally by milestone (M0–M7 in the HLD). Do not assume a directory, tool or command exists until you have checked the repo.

## Source of truth

- [docs/HLD.md](docs/HLD.md): architecture, stack, milestones, risks. Read the relevant section before changing design-level behavior.
- [docs/generate_HLD.md](docs/generate_HLD.md): the prompt used to generate the HLD. Update it when requirements change, then reflect the change in the HLD.
- `docs/adr/`: architecture decision records (created as decisions are made). Add a short ADR for any choice that changes the stack, a provider, or a public contract.

If code and HLD disagree, stop and ask, or update the HLD in the same change.

## Stack (from the HLD)

| Layer | Choice |
|-------|--------|
| Frontend | React + TypeScript installable PWA, phone-first. Tauri desktop companion later |
| Backend | Python, FastAPI API, Python workers, Postgres-backed queue (e.g. Procrastinate) |
| AI | Two-tier hosted LLMs (orchestration, audio understanding) plus self-hosted audio models: pYIN/CREPE, Basic Pitch, Demucs, librosa/Essentia, Audiveris/homr |
| Storage | PostgreSQL (pgvector later), S3-compatible object storage (R2/B2; local filesystem or MinIO in dev) |
| Hosting | One small VPS, Docker Compose, Caddy for HTTPS |
| Auth | OIDC-compatible identity provider, allowlisted to one user; provider selection open |
| CI/CD | Free GitHub Actions on a public repo, images to GHCR |

## Naming conventions

Apply these to every new package, service, folder, image and doc. Full detail in [docs/HLD.md](docs/HLD.md#naming-conventions).

1. **Organization:** `cer10`. **Product:** Motif (`motif`).
2. **Domains:** `.ai` for products that integrate with AI (`cer10.ai`); `.dev` for development, libraries, coding utilities and DX (`cer10.dev`).
3. **npm packages:** `@cer10ai/<product>-<area>`, e.g. `@cer10ai/motif-web`.
4. **Services, images, Python distributions:** `cer10ai-<product>-<area>`, e.g. `cer10ai-motif-api`. Python import names use underscores: `cer10ai_motif_api`. Images: `ghcr.io/cer10ai/cer10ai-motif-api`.
5. **Folders:** top-level folders have no org prefix (`apps/`, `docs/`, `infra/`, `services/`, `packages/`). Apps, services and packages directly below them are prefixed with the product: `apps/motif-web/`, `services/motif-api/`. Product-specific files in shared folders are prefixed too (`infra/motif-api.Dockerfile`).
6. **Compose services:** `motif-api`, `motif-proxy` (project `cer10ai`). Server deploy dir: `/home/deploy/motif`. Repo: GitHub org `cer10ai`, repository `motif`.
7. **User-facing text** (page title, PWA name, cookies) uses only the product name: Motif / `motif_session`.

## Planned layout

Create folders only when the milestone needs them. Present now: `apps/motif-web/`, `services/motif-api/`, `infra/`, `docs/`.

```text
apps/motif-web/        React + TS PWA
apps/motif-companion/  Tauri desktop companion (later)
services/motif-api/    FastAPI
services/motif-workers/ audio/ML tools, one module per tool
packages/motif-shared/ OpenAPI-generated client, job schemas
infra/                 docker-compose, Caddyfile, Dockerfiles, deploy scripts
fixtures/              small self-made or CC0 audio/MIDI/score samples
docs/                  HLD, ADRs, runbooks
```

Tooling: pnpm workspaces (TypeScript), `uv` (Python), OpenAPI-generated client so frontend and backend types stay in sync.

## Commands

Python API (run in `services/motif-api/`):

- `uv sync` install, `uv run pytest` test, `uv run ruff check .` lint, `uv run ruff format .` format, `uv run pyright` type check
- Dev server: `AUTH_DISABLED=true uv run uvicorn cer10ai_motif_api.main:get_app --factory --reload` (port 8000; `APP_ENV` defaults to `local`)

Web (run from the repo root):

- `pnpm install`, `pnpm lint`, `pnpm test`, `pnpm build` (all use `pnpm -r`)
- Dev server: `pnpm --filter @cer10ai/motif-web dev` (proxies `/api` and `/auth` to `localhost:8000`)
- TypeScript is pinned to 6.x because typescript-eslint does not support 7.x yet; revisit when it does.

Stack (from `infra/`): copy `.env.example` to `.env.local`, then
`ENV_FILE=.env.local docker compose -f docker-compose.yml -f docker-compose.local.yml --env-file .env.local up --build`.
Deploying: [docs/runbooks/deploy.md](docs/runbooks/deploy.md).

Run the smallest relevant lint/test command after a change, and the full set before finishing a milestone.

## Architecture rules

1. **Everything is an Asset.** Inputs are normalized to an Asset (`kind`: audio | midi | score). Workers take Assets in and return Assets out.
2. **Adapters for I/O.** New input sources, output targets and service connectors are adapters registered by id in configuration. Core code never references an adapter by name.
3. **Workers are self-describing tools.** Each has a name, description, input schema and output type, and is callable from both the API and the LLM agent. Tools must be idempotent, cache by input hash, and record status, duration and cost in the `JOB` table.
4. **LLMs reason; specialized models do audio work.** Do not use a general LLM for transcription, separation or pitch detection. Keep the LLM client behind a provider-agnostic wrapper.
5. **Multi-user ready.** Every table row and object-storage key carries `user_id`, and every query filters by it, even though there is one user today.
6. **Async by default.** Anything that processes audio runs as a queued job with progress (SSE), never in the request handler.
7. **Parse untrusted files in workers**, not in the API process (`ffmpeg`, OMR, MIDI/PDF parsers).
8. **Config via environment variables.** Two profiles, `local` and `prod`, use the same images. No hard-coded provider URLs or keys.

## Frontend rules

- Phone-first, responsive. Check capability before offering an input (the HLD platform table): phone = mic recording, upload, review, download; desktop = Focusrite recording, Web MIDI (Chrome/Edge), Ableton workflow.
- Record locally, then upload. Use the Screen Wake Lock API during phone recording. Accept any browser recording container (the server re-encodes with `ffmpeg`).
- No system-audio capture on the phone. Hide or explain unavailable options instead of failing.

## Code conventions

- **Python:** 3.12+, type hints everywhere, `ruff` for lint and format, Pydantic models for API and job schemas, `pytest`.
- **TypeScript:** `strict` mode, no `any` without a comment, ESLint and Prettier, Vitest for unit tests, Playwright for end-to-end.
- Keep modules small and typed. Prefer clear names over comments. Comment only non-obvious decisions.
- Prefer small, reviewable changes: one vertical slice at a time, each usable end to end.
- Do not add dependencies without a reason. Prefer the standard library or an existing dependency first.

## Testing

- Unit tests for pure logic (conversion, key/tempo helpers, schema validation).
- Worker integration tests against small golden fixtures; assert on structure (notes, tempo, key), not exact bytes.
- API contract tests from the OpenAPI spec, including auth and `user_id` scoping.
- Mock the LLM, IDP and any third-party service in CI. Never call paid APIs from automated tests.
- Fixtures must be self-made or CC0. The repository is public.

## Security & privacy

- Never commit secrets, API keys, tokens or personal data. Use environment variables, GitHub Actions secrets and `.env.example` (placeholders only).
- Never commit copyrighted audio, MIDI or scores.
- Server is internet-facing: HTTPS only, allowlisted login, rate limits, upload size/type limits, non-root resource-limited worker containers.
- User content stays private and is never used for model training. Signed URLs expire.
- Third-party terms matter: before adding a connector that fetches or processes third-party content, record a terms-of-service review in an ADR.

## Budget

Target about $25/month all-in; do not exceed $50 without a compelling reason. Features that spend money (LLM calls, GPU, audio generation) must log per-job cost, respect the configured monthly spend limit, and ask for confirmation when large. Prefer cached results and cheaper models where quality is acceptable.

## Boundaries

**Do**
- Work in small vertical slices that follow the milestone order in the HLD.
- Update the HLD, this file, or an ADR when a change affects them.
- Keep commands and layout in this file accurate.

**Ask first**
- Changing a stack choice, provider, public API contract or data model.
- Adding a large dependency, a new service to the Compose stack, or anything that raises monthly cost.
- Enabling any connector to a third-party content service.

**Never**
- Commit secrets or copyrighted media.
- Remove the `user_id` scoping, the adapter/tool contracts, or the spend limits.
- Run destructive operations (dropping data, force-pushing, deleting buckets) without explicit approval.
