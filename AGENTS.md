# AGENTS.md

Guidance for AI coding agents working in this repository. Humans: see [README.md](README.md) and [docs/HLD.md](docs/HLD.md).

## Project

**Studio** is the monorepo (GitHub `cer10ai/studio`) for the `cer10ai` organization (domains `cer10.ai` / `cer10.dev`). It will hold several products, the `cer10.ai` landing site and a shared design system:

- **Motif** (`motif`, deployed to `motif.cer10.ai`) is the first product: a **personal-use**, hosted web app (installable PWA, used from a phone and a desktop browser) that combines AI with DAWs (Ableton Live) for music creation, analysis and experimentation. The key use case is: record a melody on the phone → transcribe → export MIDI, audio and PDF sheet music → import into Ableton later from the desktop.
- **`site`**: React app for `cer10.ai`, the organization landing page (icon, navigation, hero banner, links to products and services such as `motif.cer10.ai`). Minimal scaffold.
- **`spectrum`**: the UX design-system package (`@cer10ai/spectrum`), consumed by `site`, `motif-web` and future apps: W3C DTCG tokens built with Style Dictionary (CSS, JSON, TypeScript, Swift, Kotlin, Tokens Studio), dark/light themes, React components (icons, inputs, dialog) and the brand kit.
- **`motif-ui`**: Motif-specific React components (`@cer10ai/motif-ui`: transport, waveform, audio meter, piano roll) on Spectrum tokens, see [ADR-013](docs/adr/013-motif-ui-native-and-figma.md).

**Status:** Milestones 0 (foundation) and 2 (phone melody capture) are implemented: monorepo, Nx affected CI, Release Please releases, Docker Compose with a shared proxy, OIDC login, installable PWA, recording/upload, melody transcription, MIDI/audio/PDF export (see the HLD, "Melody capture"). The architecture is defined in [docs/HLD.md](docs/HLD.md); code is built incrementally by milestone (M0–M8 in the HLD). Do not assume a directory, tool or command exists until you have checked the repo. Do not create further packages, apps or services unless asked.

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
| Hosting | One small VPS, Docker Compose, Caddy for HTTPS. `motif.cer10.ai` now; a shared `proxy` also serves `cer10.ai` once `site` exists |
| Auth | OIDC-compatible identity provider, allowlisted to one user; provider selection open |
| CI/CD | Free GitHub Actions on a public repo, images to GHCR. Nx affected builds and caching, Release Please per-component versions, per-service deploys from `main` |

## Naming conventions

Apply these to every new package, service, folder, image and doc. Full detail in [docs/HLD.md](docs/HLD.md#naming-conventions).

1. **Organization:** `cer10`. **Monorepo:** `studio`. **Products:** Motif (`motif`) first.
2. **Domains:** `.ai` for products that integrate with AI (`cer10.ai`); `.dev` for development, libraries, coding utilities and DX (`cer10.dev`). Products use subdomains (`motif.cer10.ai`); `cer10.ai` is the landing page.
3. **npm packages:** `@cer10ai/<product>-<area>`, e.g. `@cer10ai/motif-web`. Org-level packages and apps drop the product: `@cer10ai/spectrum`, `@cer10ai/site`.
4. **Services, images, Python distributions:** `cer10ai-<product>-<area>`, e.g. `cer10ai-motif-api`; org-level deployables are `cer10ai-<name>` (`cer10ai-site`). Python import names use underscores: `cer10ai_motif_api`. Images: `ghcr.io/cer10ai/cer10ai-motif-api`.
5. **Folders:** top-level folders have no org prefix (`apps/`, `docs/`, `infra/`, `services/`, `packages/`). Product-specific apps, services and packages are prefixed with the product: `apps/motif-web/`, `services/motif-api/`. Org-level units are unprefixed: `apps/site/`, `packages/spectrum/`. Product-specific files in shared folders are prefixed too (`infra/motif-api.Dockerfile`).
6. **Compose services:** `motif-api`, `motif-workers`, `motif-web` for Motif (project `cer10ai`); org-level ones are unprefixed (`site`, `proxy`); `postgres` is the stock database image. Server deploy dir: `/home/deploy/studio`. Repo: GitHub org `cer10ai`, repository `studio`.
7. **User-facing text** (page title, PWA name, cookies) uses only the product name: Motif / `motif_session`.
8. **Commits and tags:** Conventional Commits with the component as scope (`feat(motif-api): ...`); tags are `<component>-v<semver>` (`motif-api-v0.2.0`).

## Layout

Create folders only when the milestone needs them. Present now: `apps/motif-web/`, `apps/site/`, `services/motif-api/`, `services/motif-workers/`, `packages/spectrum/`, `packages/motif-ui/`, `infra/`, `scripts/ci/`, `docs/`. Items marked *(planned)* must not be created until asked.

```text
apps/motif-web/         Motif React + TS PWA              → motif.cer10.ai
apps/motif-companion/   Motif Tauri desktop companion (planned, later)
apps/site/              cer10.ai landing page             → cer10.ai
services/motif-api/     FastAPI: auth, projects/assets/jobs API, database models and migrations (Alembic), job queue, adapters, file storage
services/motif-workers/ audio/ML tools (pure functions over files) and the job runner; depends on the motif-api package
packages/spectrum/      design tokens (tokens/, built by build/ with Style Dictionary into dist/ and figma/), components (src/), brand kit (brand/)
packages/motif-ui/      Motif UI components (transport, waveform, meter, piano roll) on Spectrum tokens
packages/motif-shared/  OpenAPI-generated client, job schemas (planned)
infra/                  docker-compose, Caddyfile (proxy), static.Caddyfile (web apps), Dockerfiles, deploy.sh
scripts/ci/             CI helpers (deploy-plan.mjs) with node:test tests
fixtures/               small self-made or CC0 audio/MIDI/score samples (planned)
docs/                   HLD, ADRs, runbooks
```

Tooling: pnpm workspaces (TypeScript), `uv` (Python), Nx (task graph, affected builds, caching), Release Please (versions and releases), and (once `motif-shared` exists) an OpenAPI-generated client so frontend and backend types stay in sync.

## Monorepo workflow (see HLD section 5)

- **Branches:** feature PRs squash into `develop`; `develop` merges into `main` with a merge commit. Only `main` deploys, and only to production. `develop` publishes `sha-<git>` images and does not deploy. PR titles must be Conventional Commits (checked by CI).
- **Affected only:** CI runs lint, type-check, test and build for changed projects and their dependents (`nx affected`); a single `ci-gate` job is the required check. A `spectrum` change rebuilds `site` and `motif-web`; `infra/` is a project every deployable depends on. `lint`, `typecheck` and `test` depend on `^build`, so `spectrum`'s generated `dist/` exists before its dependents are checked.
- **Nx projects:** JS projects get targets from `package.json` scripts and are named/tagged under `nx` in `package.json` (`deployable` tag = ships as an image). The Python project uses `project.json`. A new component needs: Nx name/tags, an entry in `release-please-config.json` and `.release-please-manifest.json`, and (if deployable) `infra/<name>.Dockerfile`, a Compose service with a `<NAME>_TAG` variable, and a proxy route.
- **Versions:** independent semver per component via Release Please; images are tagged `:<version>` and `:sha-<git>`, never deployed as `:latest`.
- **Deploys:** only deployables (apps, services) ship. Libraries (`spectrum`, later `motif-shared`) ship through their dependents. Each service has its own version variable (`MOTIF_API_TAG`, `MOTIF_WORKERS_TAG`, `MOTIF_WEB_TAG`, `SITE_TAG`) in `versions.env` on the server, managed by `infra/deploy.sh`; rollback restores the previous file. Infra-only changes deploy through a manual Release workflow run with `all`.
- **Compatibility:** web and API deploy independently, so keep API changes backward compatible with the previous web build.

## Commands

Run from the repo root (Nx runs JS and Python projects and caches results):

- `pnpm install`; `uv sync` in `services/motif-api/` and `services/motif-workers/` for the Python environments
- `pnpm run check` runs lint, type-check, test and build for every project; `pnpm run affected` only for what changed vs the base branch
- Single targets: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`; one project: `pnpm exec nx run motif-api:test` (names: `motif-web`, `motif-api`, `motif-workers`, `site`, `spectrum`, `motif-ui`)
- `pnpm run test:ci-scripts` runs the CI helper tests
- Design tokens: `pnpm --filter @cer10ai/spectrum build` regenerates `packages/spectrum/dist/` (git-ignored) and `packages/spectrum/figma/` (committed; required before running app tooling directly, and run for you by `pnpm dev` in an app and by Nx); `pnpm --filter @cer10ai/spectrum dev` rebuilds on token changes
- TypeScript is pinned to 6.x because typescript-eslint does not support 7.x yet; revisit when it does.

Python API (run in `services/motif-api/`):

- `uv run pytest` test, `uv run ruff check .` lint, `uv run ruff format .` format, `uv run pyright` type check
- Dev server: `AUTH_DISABLED=true uv run uvicorn cer10ai_motif_api.main:get_app --factory --reload` (port 8000; `APP_ENV` defaults to `local`; data goes to SQLite and files under `.data/`, both git-ignored; `DATABASE_URL`/`STORAGE_DIR` override them)

Audio workers (run in `services/motif-workers/`; the tests need `ffmpeg` on the PATH and skip the ones that do, and `uv sync` pins Python 3.12 through `.python-version`):

- Same checks as the API: `uv run pytest`, `uv run ruff check .`, `uv run ruff format .`, `uv run pyright`
- Runner for local development, next to the API dev server and with the same `DATABASE_URL`/`STORAGE_DIR`: `uv run python -m cer10ai_motif_workers`. Without it uploads stay `queued`.
- A new tool needs: a pure function and options model in `src/cer10ai_motif_workers/`, a handler in `handlers.py`, and a matching `ToolSpec` in `services/motif-api/src/cer10ai_motif_api/tools.py` (a test keeps the two in sync).

Frontends (from the repo root):

- Motif: `pnpm --filter @cer10ai/motif-web dev` (port 5173; proxies `/api` and `/auth` to `localhost:8000`)
- Landing page: `pnpm --filter @cer10ai/site dev` (port 5174; the token and component reference is at `/design/`)

Stack (from `infra/`): copy `.env.example` to `.env.local` (set `APP_ENV=local`, `BASE_URL=http://motif.localhost:8080`, `HTTP_PORT=8080`, `AUTH_DISABLED=true`, `POSTGRES_PASSWORD=<any URL-safe value>`), then
`ENV_FILE=.env.local docker compose -f docker-compose.yml -f docker-compose.local.yml --env-file .env.local up --build`.
Open `http://localhost:8080` (site) and `http://motif.localhost:8080` (Motif).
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

## Design system rules

Spectrum is `packages/spectrum`; read its [README](packages/spectrum/README.md) before changing tokens or components.

- **Tokens are the source of truth.** Edit the DTCG files in `packages/spectrum/tokens/` (`core/`, `semantic/`, `products/<product>/`), never `dist/` and never hard-coded values in components or apps. Use `$type`/`$value`, keep references (`{color.teal.300}`) instead of copies, and keep `dark` and `light` defining the same paths (a test enforces it). Org-level tokens become `--c10-*`; a product's own tokens (`motif.*`) become `--motif-*`.
- **Product-specific components live in the product's UI package** (`packages/motif-ui` for Motif), org-level ones in `spectrum`. Reuse `Icon` and the input components instead of new SVG or raw controls; add icons in `packages/spectrum/src/icons/paths.ts`.
- **Generated outputs:** `packages/spectrum/figma/` is generated and committed (run the spectrum build and commit it; CI fails on drift). `dist/swift` and `dist/kotlin` are generated, not committed.
- **Components consume tokens only.** No hex, `rgb()` or named colors in CSS (Stylelint enforces it, along with unknown `--c10-*`/`--motif-*` references). Components are `c10-*` classes with `data-*` variants and never reference a product or a theme.
- **Products scope with `data-product`**, themes with `data-theme` (unset = follow the system), density with `data-density`. Put product and theme attributes on the same element or the product inside the theme.
- **Accessibility:** WCAG 2.2 AA. New themed text, status, focus or border pairs must be added to the contrast tests in `packages/spectrum/src/tokens.test.ts`. AI-generated content always gets a provenance label or icon, never color alone. Respect `prefers-reduced-motion` and the touch target sizes.
- **Brand assets** come from `packages/spectrum/brand/` (import as `@cer10ai/spectrum/brand/...`); do not copy them into apps. Favicons, theme colors and PWA icons are injected by the `@cer10ai/spectrum/vite` plugin.
- **Fonts** are self-hosted through `@cer10ai/spectrum/fonts.css`; do not add third-party font or CSS CDNs (the CSP is `default-src 'self'`; no inline scripts).
- Adding a new product palette means a new `tokens/products/<name>/` folder and an entry in `products` in `packages/spectrum/build/config.mjs`; ask first (see Boundaries).

## Code conventions

- **Python:** 3.12+, type hints everywhere, `ruff` for lint and format, Pydantic models for API and job schemas, `pytest`.
- **TypeScript:** `strict` mode, no `any` without a comment, ESLint and Prettier, Vitest for unit tests, Playwright for end-to-end. CSS: Stylelint with the shared `@cer10ai/spectrum/stylelint` config (`pnpm lint`).
- Keep modules small and typed. Prefer clear names over comments. Comment only non-obvious decisions.
- Prefer small, reviewable changes: one vertical slice at a time, each usable end to end.
- Do not add dependencies without a reason. Prefer the standard library or an existing dependency first.

## Testing

- Unit tests for pure logic (conversion, key/tempo helpers, schema validation).
- Worker integration tests against small golden fixtures; assert on structure (notes, tempo, key), not exact bytes.
- API contract tests from the OpenAPI spec, including auth and `user_id` scoping.
- Mock the LLM, IDP and any third-party service in CI. Never call paid APIs from automated tests.
- Fixtures must be self-made or CC0. The repository is public.
- Design system: token structure, theme parity, WCAG contrast and components are tested in `packages/spectrum` (`pnpm exec nx run spectrum:test`).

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
- Changing a stack choice, provider, public API contract or data model, or renaming public design tokens (`--c10-*`, `--motif-*`) or the token architecture.
- Adding a new package, app or service (including `site`, `spectrum` and `motif-ui`), a large dependency, a new service to the Compose stack, or anything that raises monthly cost.
- Enabling any connector to a third-party content service.

**Never**
- Commit secrets or copyrighted media.
- Remove the `user_id` scoping, the adapter/tool contracts, or the spend limits.
- Run destructive operations (dropping data, force-pushing, deleting buckets) without explicit approval.
