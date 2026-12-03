# Motif – High Level Design (HLD)

> **Naming:** the product is **Motif**, deployed to `motif.cer10.ai`; `cer10` is the organization. The code lives in the **studio** monorepo (GitHub `cer10ai/studio`), which will hold all cer10 products, the `cer10.ai` landing site and the shared `spectrum` design system. This HLD describes Motif; repository-wide topics (monorepo, caching, releases, deployment) are in [section 5](#5-repository-cicd--development-workflow). Identifiers follow the [naming conventions](#naming-conventions).

A hosted web application (installable on a phone as a PWA) that combines AI with Digital Audio Workstations (DAW) for music creation, analysis, and experimentation. It is built for **personal use**, grown incrementally with AI assistance, and designed so multi-user support is a small step rather than a rewrite.

## 1. Goals, Scope & Non-Goals

| Area | Requirement |
|------|-------------|
| Inputs | System audio, audio interface (e.g. Focusrite), audio upload (.wav/.mp3/.mp4), MIDI upload, sheet music (.pdf/.jpg/.png) |
| Outputs | Audio (.wav/.mp3/.mp4), MIDI, sheet music (.pdf) |
| Connectivity | LLM (analysis, categorization, generation, tool-calling), Ableton Live, storage/databases |
| Extensibility | New input sources, output formats and service connections can be added through adapters (see [Extension points](#extension-points)) |

**Scale:** one user, a handful of concurrent jobs, one small server, no GPU assumed.
**Budget:** target about $25/month all-in; avoid exceeding $50 without a compelling reason (see [Cost](#8-operations-backup--cost)).
**Non-goals:** billing, public sharing, real-time collaboration, native app-store release.

### Key use cases

1. **Phone melody capture (primary):** sing or hum a melody into the phone → the server transcribes it → sheet music (PDF), MIDI and audio are ready to download → import into Ableton later from the desktop.
2. **Studio capture (desktop):** record mics, keys and bass through the Focusrite, and MIDI from keys, in the desktop browser → analyze/transcribe → export → import into Ableton.

### Platform capabilities

Not every input works everywhere. The UI should hide or explain unavailable options.

| Capability | Desktop browser | Phone (PWA) | Desktop companion (later) |
|------------|:---:|:---:|:---:|
| Upload audio / MIDI / sheet music | ✅ | ✅ | ✅ |
| Phone mic recording | n/a | ✅ | n/a |
| Focusrite recording (mics, keys, bass) | ✅ (class-compliant device via `getUserMedia`) | not needed | ✅ |
| MIDI from keys (live) | ✅ Chrome/Edge (Web MIDI); ❌ Safari | ❌ | ✅ |
| System audio capture | ⚠️ tab audio only | ❌ | ✅ (loopback) |
| Review, playback, download | ✅ | ✅ | ✅ |
| Send to Ableton | ❌ (download only) | ❌ | ✅ |

Phone recording notes: record locally first, then upload (survives a weak connection); keep the screen awake (Screen Wake Lock) because iOS stops recording when the page is backgrounded; the browser returns different containers (Safari: MP4/AAC, Chrome: WebM/Opus), so the server always re-encodes with `ffmpeg`.

## 2. Architecture Overview

All inputs are normalized into a common **Asset** (audio, MIDI, or score). Processing runs as asynchronous **jobs**. An **LLM agent** orchestrates analysis and generation by calling workers as tools. Results are stored and exported.

```mermaid
flowchart LR
    subgraph Clients
        PWA["Web/PWA (desktop + phone)"]
        BRIDGE["Desktop companion (later):<br/>loopback capture + DAW bridge"]
    end

    subgraph Host["Single VPS - Docker Compose"]
        PROXY["Shared reverse proxy + TLS<br/>(motif.cer10.ai, cer10.ai)"]
        API[API + Auth]
        ORCH[AI Orchestrator]
        W[Audio/ML Workers]
        DB[(PostgreSQL + job queue)]
    end

    OBJ[(S3-compatible object storage)]

    subgraph External
        IDP[IDP / SSO - OIDC]
        LLM[LLM Provider]
        GPU[On-demand GPU - optional]
        ABL[Ableton Live]
    end

    PWA --> PROXY --> API
    BRIDGE --> PROXY
    API <--> IDP
    API --> DB
    API --> ORCH <--> LLM
    ORCH --> DB
    DB --> W
    W <--> OBJ
    W -.-> GPU
    API --> OBJ
    BRIDGE --> ABL
```

### Core components

| Component | Responsibility |
|-----------|----------------|
| Web/PWA | Capture/upload, playback, visualization (waveform, piano roll, notation), export. Responsive, phone-first |
| API | Auth, projects/assets/jobs endpoints, ingest validation, presigned upload/download URLs, progress via SSE |
| AI Orchestrator | LLM agent with tool-calling over the worker tools; stores analysis and tags |
| Workers | Stem separation, audio→MIDI, tempo/key/chord analysis, optical music recognition (OMR), generation, rendering |
| Job queue | Postgres-backed queue; no extra broker to run |
| Desktop companion (later) | Loopback audio capture and the Ableton bridge; a thin local app (e.g. Tauri) |

### Input / output mapping

| Input | Capture path | Normalized to |
|-------|--------------|---------------|
| System audio | Desktop companion loopback (BlackHole on macOS); browser tab audio via `getDisplayMedia` as fallback | Audio |
| Audio interface (Focusrite: mics, keys, bass) | Desktop browser `getUserMedia` with device selection (record to WAV in the browser) | Audio |
| Phone mic (sung/hummed melody) | Phone PWA `getUserMedia` + `MediaRecorder`; re-encoded server-side | Audio |
| MIDI from keys (live) | Web MIDI API (Chrome/Edge) recorded into a MIDI asset | MIDI |
| Audio file (.wav/.mp3/.mp4) | Upload; `ffmpeg` decode | Audio |
| MIDI file | Upload | MIDI |
| Sheet music (.pdf/.jpg/.png) | OMR worker (Audiveris / homr), with a review step | MusicXML → MIDI |

| Output | Produced by |
|--------|-------------|
| Audio (.wav/.mp3/.mp4) | `ffmpeg` encode of mixes or stems (mp4 = audio plus waveform/static video) |
| MIDI | Audio→MIDI worker or generated/edited MIDI |
| Sheet music (.pdf) | MIDI → MusicXML (`music21`) → engraving (LilyPond / Verovio / MuseScore CLI) |

### Primary data flow (ingest → analyze → export)

```mermaid
sequenceDiagram
    actor U as User (phone or desktop)
    participant C as Web/PWA
    participant A as API
    participant S as Object Storage
    participant O as AI Orchestrator
    participant W as Workers

    U->>C: Upload / record
    C->>A: Request upload URL
    A-->>C: Presigned URL
    C->>S: Upload raw asset
    C->>A: Create asset + analysis job
    A->>O: New asset event
    O->>W: Tool calls (stems, MIDI, key/tempo, OMR)
    W->>S: Write derived assets
    O->>O: LLM analysis, tags, suggestions
    O-->>C: Progress + results (SSE)
    U->>C: Request export
    C->>A: Export (WAV/MIDI/PDF)
    A->>S: Render + store
    A-->>C: Download link
```

### Ableton Live integration

Ableton has no public cloud API, and the server is remote, so integration is local to the desktop.

```mermaid
flowchart LR
    SRV[Hosted app: export WAV stems + MIDI] -->|download / sync| BR[Desktop companion]
    BR -->|Write to Ableton User Library / project folder| ABL[Ableton Live]
    BR -.->|Optional: AbletonOSC Remote Script| ABL
```

1. **MVP:** download exports and drag them into Ableton (no companion needed). This works in Live 12 Lite.
2. **Later:** the companion syncs exports into a watched folder or the Ableton User Library.
3. **Later:** live control (create tracks, insert clips, set tempo) through a Python Remote Script such as AbletonOSC. This does not need Max for Live.

**Edition check (Live 12 Lite):**

| Need | Lite | Upgrade required? |
|------|------|-------------------|
| Import audio/MIDI files by drag-and-drop | ✅ | No |
| Python Remote Script control (AbletonOSC) | ✅ (verify on your install) | No |
| Max for Live device (e.g. in-Live "send to Motif" panel) | ❌ not supported | Suite, or Standard + Max for Live add-on |
| Many stems in one project | ⚠️ limited to 8 audio/MIDI tracks and 16 scenes | Standard or Suite |

**Recommendation:** stay on Lite for now. File-based import needs no upgrade; verify Remote Script compatibility before relying on it. Consider an upgrade only if a verified limitation blocks a desired workflow, and check Ableton's current edition comparison before buying.

### Extension points

New inputs, outputs and service connections plug in as **adapters** behind fixed interfaces, so the core (API, orchestrator, workers, storage) does not change.

```mermaid
flowchart LR
    subgraph Inputs["Input adapters"]
        I1[Upload]
        I2[Browser recording]
        I3["Future: new source"]
    end
    subgraph Core
        ASSET[Asset model]
        JOBS[Jobs + worker tools]
    end
    subgraph Outputs["Output adapters"]
        O1[Download: WAV / MIDI / PDF]
        O2[Ableton sync]
        O3["Future: new target"]
    end
    I1 --> ASSET
    I2 --> ASSET
    I3 -.-> ASSET
    ASSET --> JOBS --> ASSET
    ASSET --> O1
    ASSET --> O2
    ASSET -.-> O3
```

| Extension | Contract | Example additions |
|-----------|----------|-------------------|
| Input adapter | Produces an Asset (`kind`, `storage_key`, `metadata`, `source` = adapter id) | A link-based audio source, a new file format |
| Output adapter | Consumes an Asset and delivers it (file, sync, or API call) | Another DAW, a cloud drive |
| Worker tool | Asset(s) in, Asset(s) out, described by a schema (see [Worker contract](#worker-tool-contract)) | A new analyzer or generator |
| Service connector | Server-side client with its own config and secrets; mocked in tests | A new AI or music API |

Rules: adapters are registered by id in configuration, never referenced by name in core code, and any third-party terms-of-service review is recorded in an ADR before the adapter is enabled.

## 3. Recommendations

Each area lists the top three options. **★ marks the recommended choice.**

### 3.1 Frontend technology stack

**A. ★ React + TypeScript installable PWA (responsive, phone-first); Tauri desktop companion later**
- One web codebase serves phone and desktop. A PWA installs to the phone home screen with no app store.
- Web Audio API, Canvas/WebGL and notation libraries (VexFlow, OpenSheetMusicDisplay, wavesurfer.js) are mature.
- Tauri is added only when system-audio capture or the Ableton bridge is needed.
- Pro: largest ecosystem; fastest iteration; phone support from day one.
- Con: iOS PWA limits (background audio, no system-audio capture, limited share-target support).

**B. Flutter (web, mobile, desktop)**
- Pro: a single codebase for all platforms; consistent rendering.
- Con: weaker web audio/DOM interop; fewer audio/notation libraries; large web bundle.

**C. Electron + React (desktop) and React Native (mobile)**
- Pro: mature desktop path with full Node access for native audio and the DAW bridge.
- Con: two UI codebases; heavy runtime; app-store friction for a personal app.

### 3.2 Backend technology stack

**A. ★ Python (FastAPI) API + Python workers, Postgres-backed queue, one Docker Compose stack**
- Python is the native language of the audio/ML stack (librosa, Demucs, Basic Pitch, music21, PyTorch). API and workers share code.
- A Postgres-backed queue (e.g. Procrastinate) removes the need for Redis or a broker. Workers run as separate containers that can be scaled or moved to a GPU host later.
- Pro: fewest moving parts; no language bridge; simple local development.
- Con: lower raw API throughput than Node/Go (irrelevant at this scale); a dedicated broker may be needed if load grows.

**B. TypeScript (NestJS) API + Python ML worker services**
- Pro: shared types with the frontend; strong realtime story.
- Con: two languages and a service boundary to maintain.

**C. Serverless/managed (AWS API Gateway + Lambda + Step Functions + Batch)**
- Pro: scales to zero; managed orchestration and GPU jobs.
- Con: cold starts; Lambda limits on large audio files; vendor lock-in; harder local development; more to learn and pay for.

### 3.3 AI/LLM technology stack

The stack has two layers: a **reasoning LLM** (analysis, categorization, tool-calling) and **audio/music models** (signal processing and generation).

**A. ★ Hosted LLM API + self-hosted open-source audio models (CPU by default)**
- Principle: **LLMs reason; specialized models do the audio work.** General LLMs are not accurate transcribers, so transcription, separation and analysis use dedicated models, and the LLM orchestrates them, interprets results and handles tagging/categorization.
- LLM roles (two tiers keep cost low; keep a provider-agnostic wrapper):
  - Orchestration and tool-calling: a mid-tier model from a major provider (Claude, GPT or Gemini families all work; pick by current price and tool-calling quality, see [ADR-005](#11-adr-index)).
  - Audio understanding (genre, mood, instrumentation, description): a model with native audio input, e.g. a Gemini Flash-class model, used sparingly on short clips.
- Audio models:
  - Melody from voice (primary use case): a monophonic pitch tracker (pYIN or CREPE), followed by note segmentation, tempo estimation and quantization. Basic Pitch is the fallback and covers polyphonic input.
  - Basic Pitch: audio→MIDI for instruments and polyphony.
  - Demucs: stem separation (CPU works, but slowly; acceptable as a background job).
  - librosa / Essentia / madmom: tempo, key, beat, chords.
  - Whisper: lyric transcription.
  - Audiveris / homr: OMR.
- Generation:
  - Symbolic: the LLM emits MIDI/ABC/MusicXML through a validated tool schema (cheap, and the best fit for the budget).
  - Audio: MusicGen or Stable Audio Open (check licenses; some weights are non-commercial, which is fine for personal use). This is the main cost risk, so it is a late milestone and uses pay-per-use GPU.
- Heavy jobs can be sent to an on-demand GPU service (Modal, RunPod, Replicate) when needed, keeping idle cost at zero.
- Pro: best reasoning and tool-use quality; no per-call cost for audio processing; providers can be swapped.
- Con: LLM token cost and data leaves the server; CPU processing is slow for long tracks.

**B. Fully self-hosted/open-source (Ollama or vLLM + open audio models)**
- Pro: full data privacy; no per-token fees.
- Con: needs a GPU server (costly to host 24/7); weaker tool-calling and music reasoning.

**C. Managed music-AI APIs (e.g. Stable Audio, ElevenLabs Music) + hosted LLM**
- Pro: the fastest route to high-quality audio generation; no GPU management.
- Con: per-generation cost; less control; dependent on vendor terms.

### 3.4 Storage/databases technology stack

**A. ★ PostgreSQL (+ pgvector later) and S3-compatible object storage**
- Postgres holds users, projects, asset metadata, analysis results and job state. pgvector can store embeddings later for similarity search.
- Object storage holds audio, stems, MIDI and PDFs, served by presigned URLs. Use Cloudflare R2 or Backblaze B2 in production (low or no egress cost for phone streaming) and the local filesystem or MinIO in development.
- Pro: portable; the same schema serves one user or many; cheap storage for large files.
- Con: Postgres must be backed up (see [Backup](#8-operations-backup--cost)).

**B. Supabase (managed Postgres + Storage + Auth)**
- Pro: fastest to start; auth, storage and Postgres in one product; removes the database from your VPS.
- Con: vendor coupling; free-tier limits and project pausing; less suited to large audio volumes.

**C. SQLite + local disk**
- Pro: the simplest possible start; a single file to back up.
- Con: awkward for multiple worker containers and future multi-user; storage is tied to the VPS disk.

### Recommended stack (summary)

| Layer | Choice |
|-------|--------|
| Frontend | React + TypeScript PWA (phone-first); Tauri companion later; Spectrum design system (DTCG tokens, Style Dictionary) |
| Backend | Python FastAPI + Python workers + Postgres-backed queue |
| AI | Two-tier hosted LLMs (orchestration + audio understanding) with self-hosted pYIN/CREPE, Basic Pitch, Demucs, Essentia, OMR; optional on-demand GPU |
| Storage | PostgreSQL (+ pgvector later) + S3-compatible object storage (R2/B2) |
| Hosting | One small VPS, Docker Compose, reverse proxy with automatic HTTPS (e.g. Caddy) |

## 4. Security & Auth

- **Login:** Use an OpenID Connect (OIDC)-compatible identity provider, restricted to an allowlist of one account, with passkeys/2FA enabled where available. Google is a candidate; GitHub login would require an OIDC-compatible identity provider that supports it. Provider selection remains open; see [ADR-003](adr/003-oidc-and-user-scoping.md).
- **Multi-user readiness:** every table row and object-storage key is scoped by `user_id`, and every query filters by it. Adding users is then a configuration change.
- **Internet-facing hardening:** HTTPS only, secure session cookies or short-lived tokens, rate limiting, upload size/type limits, and a firewall exposing only 80/443.
- **Untrusted files:** run `ffmpeg`, OMR and other parsers in the worker containers (non-root, resource-limited), never in the API process.
- **Secrets:** environment variables on the host and GitHub Actions secrets; `.env.example` only in the repo. Provider API keys (LLM and any future connectors) are server-side only.
- **Privacy:** content stays private, signed URLs expire, and no content is used for model training. Verify the LLM provider's data-retention terms.

## 5. Repository, CI/CD & Development Workflow

### Monorepo layout

`studio` is the monorepo for the `cer10ai` organization. The first product is **Motif** (`motif.cer10.ai`). Items marked *(planned)* do not exist yet; create them only when their milestone needs them.

```text
studio/                       # GitHub: cer10ai/studio
├── apps/
│   ├── motif-web/            # Motif React + TS PWA          (@cer10ai/motif-web)         → motif.cer10.ai
│   ├── motif-companion/      # Motif Tauri desktop companion (planned, later)
│   └── site/                 # cer10.ai landing page         (@cer10ai/site)              → cer10.ai
├── services/
│   ├── motif-api/            # FastAPI                       (cer10ai-motif-api)
│   └── motif-workers/        # audio/ML job tools and runner (cer10ai-motif-workers)
├── packages/
│   ├── spectrum/             # design tokens (DTCG + Style Dictionary), components, brand kit (@cer10ai/spectrum)
│   ├── motif-ui/             # Motif UI components: transport, waveform, meter, piano roll (@cer10ai/motif-ui)
│   └── motif-shared/         # OpenAPI-generated client, job schemas (@cer10ai/motif-shared) (planned)
├── infra/                    # docker-compose, Caddyfile, Dockerfiles, deploy script
├── scripts/ci/               # CI helpers (deploy planning) with node:test tests
├── fixtures/                 # small self-made / CC0 audio, MIDI, score samples
├── nx.json                   # task graph, caching, affected
├── release-please-config.json, .release-please-manifest.json
└── docs/                     # HLD, ADRs (docs/adr/), runbooks
```

**Products, sites and shared code**

| Unit | Kind | Hostname | Notes |
|------|------|----------|-------|
| `motif` (`motif-web` + `motif-api` + `motif-workers`) | Product | `motif.cer10.ai` | The first product; the rest of this HLD |
| `site` | App (React) | `cer10.ai` | Organization landing page: icon, navigation, hero banner, and a list of products and services (Motif links to `motif.cer10.ai`). Scaffolded: `apps/site` |
| `spectrum` | Library | none (not deployed) | The frontend design system and cer10.ai brand kit: DTCG tokens built with Style Dictionary into CSS, JSON, TypeScript, Swift, Kotlin and Tokens Studio files; themes; React components (icons, inputs, dialog, buttons, panels) and a Vite plugin. Implemented: `packages/spectrum`, consumed by `site` and `motif-web`; see [Design system](#design-system) |
| `motif-ui` | Library | none (not deployed) | Motif-specific components built on Spectrum tokens: transport, waveform, audio meter, piano roll. Implemented: `packages/motif-ui`, consumed by `site` (design reference) and, as Motif screens are built, `motif-web` |

```mermaid
flowchart LR
    subgraph Libraries
        SPEC["spectrum<br/>design system + brand assets"]
        SHARED["motif-shared<br/>OpenAPI client, job schemas"]
    end
    subgraph Apps
        SITE["site<br/>cer10.ai"]
        WEB["motif-web<br/>motif.cer10.ai"]
    end
    subgraph Services
        API["motif-api"]
        WRK["motif-workers"]
    end
    MUI["motif-ui<br/>Motif components"]
    SPEC --> MUI
    SPEC --> SITE
    SPEC --> WEB
    MUI --> SITE
    MUI --> WEB
    SHARED --> WEB
    API -. "OpenAPI spec generates" .-> SHARED
    API --> WRK
    SITE -. "links to" .-> WEB
```

Solid arrows are build-time dependencies; a change to the source of an arrow affects everything it points to. The dashed OpenAPI edge (not yet implemented, because `motif-shared` does not exist) will cross the Python/TypeScript boundary and be declared explicitly in the build graph (see [Build caching](#build-caching-and-affected-only-builds)). `infra/` is also an Nx project that every deployable depends on, so a change to a Dockerfile, the Caddyfile or Compose rebuilds all deployables.

Tooling: pnpm workspaces for TypeScript, `uv` for Python, Nx for the task graph and caching, Release Please for versioning, and (once `motif-shared` exists) an OpenAPI-generated client so frontend and backend types stay in sync.

### Design system

**Implemented in `packages/spectrum`; decision in [ADR-012](adr/012-spectrum-design-tokens.md).** Visual design rationale and token documentation are in the package [README](../packages/spectrum/README.md); a generated reference (swatches, type, spacing, motion, components) is served at `cer10.ai/design/`.

```mermaid
flowchart LR
    SRC["tokens/*.tokens.json<br/>W3C DTCG 2025.10"] --> SD["Style Dictionary v5<br/>custom transforms + formats"]
    SD --> CSS["dist/css<br/>layered custom properties"]
    SD --> JSON["dist/json<br/>resolved tokens per theme"]
    SD --> TS["dist/ts<br/>typed var() references"]
    SD --> NAT["dist/swift, dist/kotlin<br/>SwiftUI and Compose"]
    SD --> FIG["figma/<br/>Tokens Studio sets + themes"]
    CSS --> APPS["site, motif-web"]
    TS --> APPS
    JSON --> TEST["WCAG contrast + parity tests"]
    JSON --> DOC["site /design reference"]
```

- **Token layers:** core (primitives) → semantic (themes `dark` and `light`, density, reduced motion) → product (`data-product="motif"`: teal accent and Motif track, harmony, graph, transport and meter tokens) → component CSS. References stay `var()` references in the output.
- **Naming:** `--c10-*` for org-level tokens, `--motif-*` for a product's own tokens; classes are `c10-*`.
- **Theming:** dark is the default; `system | light | dark` is stored locally and applied as `data-theme` by a small external script before first paint, so it works under the `default-src 'self'` CSP. `data-density` selects compact, comfortable or touch sizing.
- **Delivery:** `@cer10ai/spectrum/styles.css` (tokens, base, components), `products/motif.css` (Motif tokens), self-hosted variable fonts (`fonts.css`), and a Vite plugin that injects the theme script, `theme-color` metas and favicons and ships the PWA icons from the brand kit.
- **Components:** Spectrum has `Button`, `Panel`, `Card`, `HeroBanner`, `Icon` (own outlined set), `TextField`, `TextArea`, `Select`, `Checkbox`, `Switch`, `Slider`, `Dialog` (native `<dialog>`), `Logo`, `ProvenanceBadge` and `ThemeToggle`. The site landing page uses the brand hero artwork above Products, Services and Design cards. `motif-ui` has `Transport`, `Waveform`, `AudioMeter` and a keyboard-accessible `PianoRoll`; it reads Spectrum tokens only.
- **Other platforms:** Style Dictionary also emits SwiftUI (`dist/swift`) and Compose (`dist/kotlin`) token objects for colors, dimensions, durations, numbers, weights and families (the Swift output is type-checked in tests), for the Tauri companion's native shells or a later mobile app. Tokens Studio sets and themes are generated into `packages/spectrum/figma/` (committed; CI fails on drift) for one-way sync to Figma: design reads code, and Figma-side edits are made back in the DTCG files through a PR.
- **Quality:** broken references fail the build; Vitest asserts token structure and WCAG 2.2 AA contrast for text, status, focus and border pairs in every theme and product theme; Stylelint forbids literal colors and unknown token variables in app CSS. AI-generated content must always carry a provenance label or icon, never color alone (`ProvenanceBadge`).
- **Frontend consequence:** Motif components that need color, spacing or motion read tokens (CSS variables, or `cssVar()` in TypeScript for canvas drawing) and never hard-code values.

### Naming conventions

1. **Organization:** `cer10`. **Monorepo:** `studio`. **Products:** Motif (`motif`) first; others later.
2. **Top-level domains:** `.ai` for products that integrate with AI (`cer10.ai`); `.dev` for development, software libraries, coding utilities and developer experience (`cer10.dev`). Each product is served from a subdomain of the org domain (`motif.cer10.ai`); the bare domain (`cer10.ai`) is the organization landing page.
3. **npm packages:** `@<org-scope>/<product>-<area>` for product code, scope `@cer10ai`, product `motif`, area `web`, `api`, `shared`, etc. Example: `@cer10ai/motif-web`. Org-level (product-agnostic) packages and apps drop the product segment: `@cer10ai/spectrum`, `@cer10ai/site`.
4. **Services (deployables, container images, Python distributions):** `<org>-<product>-<area>`, org `cer10ai`. Examples: `cer10ai-motif-api`, `cer10ai-motif-workers`. Org-level deployables are `cer10ai-<name>` (`cer10ai-site`). Python import packages use underscores (`cer10ai_motif_api`). Container images are published as `ghcr.io/<owner>/cer10ai-<name>`.
5. **Workspace folders:** top-level folders carry no org prefix (`apps/`, `docs/`, `infra/`, `services/`, `packages/`). Product-specific apps, services and packages directly below them are prefixed with the product name (`apps/motif-web/`, `services/motif-api/`) so several products can share the repo, or one can be lifted into its own repo. Org-level units are unprefixed (`apps/site/`, `packages/spectrum/`). Shared, product-agnostic folders (`infra/`, `docs/`, `fixtures/`) stay unprefixed; product-specific files inside them are prefixed (`infra/motif-api.Dockerfile`).
6. **Compose services:** `<product>-<area>` for product services (`motif-api`) and `<name>` for org-level ones (`site`, `proxy`); the Compose project is the org (`cer10ai`), so containers are named `cer10ai-motif-api-1`.
7. **Repository and environments:** GitHub org `cer10ai`, repository `studio` (`https://github.com/cer10ai/studio`); server deploy directory `/home/deploy/studio`. Image names use the org prefix `cer10ai-`, not the repository name.
8. **User-facing name:** the product name only (**Motif**), never the org identifiers (page title, PWA name, session cookie `motif_session`). The landing page may show the organization name and brand.
9. **Git tags:** `<component>-v<semver>` per released component (`motif-api-v0.2.0`, `spectrum-v0.3.0`); see [Versioning and releases](#versioning-and-releases).

### Branching and environments

| Branch | Purpose | Deploys |
|--------|---------|---------|
| `feature/*` → PR | Small vertical slices, squash-merged into `develop` with a Conventional Commit title | none |
| `develop` | Integration branch; always green | none (publishes `sha-<git>` images only; there is no staging environment, to stay within budget) |
| `main` | Release branch; production state | production VPS, per released component |

`develop` is merged into `main` with a **merge commit** (not a squash) so the Conventional Commits from `develop` stay visible to the release tooling. Production is the only deployed environment; the local Compose profile covers everything else.

Repository settings that complete the workflow (GitHub *Settings → Branches*): protect `develop` and `main`, require the `ci-gate` and `conventional-title` status checks, allow squash merging on `develop` PRs and merge commits on `main`, and store a `RELEASE_PLEASE_TOKEN` secret (fine-grained PAT or GitHub App) so release PRs trigger CI, since PRs opened with `GITHUB_TOKEN` do not.

### CI/CD (free GitHub Actions)

```mermaid
flowchart TD
    PR["Pull request to develop or main"] --> PLAN1["Plan: nx affected vs merge base"]
    PLAN1 --> CHK1["Lint, type-check, test, build (affected only)"]
    CHK1 --> IMG1["Docker build, no push (affected deployables)"]
    IMG1 --> GATE["ci-gate: single required check"]
    PR --> SCAN["Dependabot, CodeQL, secret scanning"]

    DEV["Merge to develop"] --> PLAN2["Plan: nx affected vs last green develop SHA"]
    PLAN2 --> CHK2["Same checks (affected only)"]
    CHK2 --> IMG2["Push ghcr.io/cer10ai/cer10ai-name:sha-git"]

    MAIN["Merge to main"] --> RP["Release Please: open or update release PR per component"]
    RP -->|"release PR merged"| TAGS["Tags + GitHub Releases: component-vX.Y.Z"]
    TAGS --> DEPLOYSET["Deploy set = released deployables + Nx dependents of released libraries"]
    MANUAL["Manual run: all"] --> DEPLOYSET
    DEPLOYSET --> BUILD["Build + push images :version and :sha-git"]
    BUILD --> MANIFEST["deploy.sh: update only changed entries in versions.env"]
    MANIFEST --> UP["compose pull + up -d --wait: backends, web apps, proxy"]
    UP --> OK{"Healthy?"}
    OK -- "no" --> ROLL["Restore versions.env.prev, up -d"]
```

- Runners have no GPU and limited time, so CI tests use short fixtures and mock the LLM and external APIs.
- The repository is public: never commit secrets or copyrighted media; fixtures must be self-made or CC0.
- The `production` environment (manual approval) guards the deploy job; deploys are serialized with a `concurrency` group.
- Workflows: [ci.yml](../.github/workflows/ci.yml) (checks and images), [release.yml](../.github/workflows/release.yml) (Release Please, publish, deploy), [pr-title.yml](../.github/workflows/pr-title.yml) (Conventional Commit titles), [codeql.yml](../.github/workflows/codeql.yml).

### Build caching and affected-only builds

**Implemented with [Nx](https://nx.dev).** It is polyglot: JavaScript projects expose their `package.json` scripts as targets (`lint`, `typecheck`, `test`, `build`), and the Python project (`services/motif-api/project.json`) wraps `uv run ruff|pyright|pytest`. Project names and tags live in `package.json` under `nx` (`deployable` marks what ships as an image). Run everything with `pnpm run check`, or only what changed with `pnpm run affected`.

- **Project graph.** JavaScript dependencies are inferred from `workspace:*` references (`site` and `motif-web` depend on `spectrum`). `spectrum` has a generated `build` output (`dist/`), so `lint`, `typecheck` and `test` of every project depend on `^build`. `infra/` is a project that every deployable depends on. Future cross-language edges (the OpenAPI contract from `motif-api` to `motif-shared`) are declared as `implicitDependencies`.
- **Affected.** `nx affected -t lint typecheck test build` runs only the changed projects plus everything that depends on them, so a `spectrum` change rebuilds and retests `site` and `motif-web`, while a `motif-api` change does not touch `site`. Documentation-only changes affect nothing.
- **Computation cache.** Task results are cached by a hash of inputs (the project's files, its dependencies' files, `nx.json`). Locally this is `.nx/cache` (git-ignored); in CI it is restored with `actions/cache` (free). A remote cache (Nx Cloud free tier or a self-hosted bucket) can replace it if CI time grows. Nx Cloud stays disabled (`neverConnectToCloud`).
- **Contract drift.** Once `motif-shared` exists, CI will regenerate the OpenAPI client and fail if it is stale.
- **Gate.** Path-skipped or empty-matrix jobs would block merges when marked required, so one aggregate `ci-gate` job is the only required status check.

| Event | Compared against | Runs |
|-------|------------------|------|
| Pull request | Merge base with the target branch (`nrwl/nx-set-shas`, `fetch-depth: 0`) | Affected lint, type-check, test, build; Docker build without push for affected deployables |
| Merge to `develop` | Last successful `develop` run | Same affected checks, then push `sha-<git>` images |
| Merge to `main` | Last successful `main` run | Same affected checks; the Release workflow then runs Release Please and the deploy set (see [Deployment](#deployment-from-main)) |
| Nightly / manual | Nothing (everything) | Full run with the cache bypassed (`--skip-nx-cache`), so a poisoned cache cannot hide failures |

Other caches stay in place: the uv cache (keyed on each `uv.lock`), the pnpm store (keyed on `pnpm-lock.yaml`), Docker BuildKit layers (`type=gha`, one scope per image) and BuildKit cache mounts for `uv` and `pnpm` in the Dockerfiles. GitHub caches are scoped by branch: a PR restores from its base branch and the default branch, and the 10 GB per-repository limit evicts the least recently used entries.

Alternatives considered: **Turborepo** (simpler, but models only the JavaScript graph, so Python would need `paths-filter` on the side) and plain **`dorny/paths-filter`** (no graph, so a `spectrum` change would not select its dependents). See [ADR-009](adr/009-affected-builds-and-caching.md).

### Versioning and releases

**Recommendation: independent semantic versions per component, driven by Conventional Commits and [Release Please](https://github.com/googleapis/release-please) in manifest mode.** Release Please is GitHub-native and free, and handles Node (`package.json`), Python (`pyproject.toml`) and generic components in one repository.

- **Components** are the deployables and libraries: `motif-web`, `motif-api`, `site`, `spectrum`, `motif-ui`, `motif-workers` today, later `motif-shared`. Each has its own version, `CHANGELOG.md` and tag (`motif-api-v0.2.0`). `release-please-config.json` and `.release-please-manifest.json` at the repo root list them; `bootstrap-sha` keeps the pre-monorepo history out of the first changelogs. Adding a component means adding it to both files.
- **Commits** follow Conventional Commits with the component as scope (`feat(motif-api): ...`, `fix(spectrum): ...`). `feat` bumps minor, `fix` patch, `!` or `BREAKING CHANGE:` bumps minor while in `0.x` (`bump-minor-pre-major`) and major afterwards. The [PR title check](../.github/workflows/pr-title.yml) enforces the format and the allowed scopes. Dependabot uses `fix(deps)` for runtime dependencies so they release, and `chore(deps-dev)` for development ones so they do not.
- **Release PRs.** Release Please keeps one open release PR per component on `main` with the version bump and changelog (for Python it also updates `uv.lock`). Merging it creates the tag and GitHub Release.
- **Dependents.** Release Please is path-based and does not follow the dependency graph. The deploy step asks Nx for the deployables that depend on each released component (`nx show projects --affected --files=<component>/CHANGELOG.md --projects tag:deployable`). A dependent that was not released itself is rebuilt and tagged `<version>-<short sha>` (for example `0.1.0-3fa9c12` after a `spectrum` release). Python-to-TypeScript changes will flow through the committed OpenAPI client once `motif-shared` exists.
- **Known gap.** Changes only under `infra/` (Dockerfiles, Caddyfile, Compose) belong to no component, so they do not trigger a release. Deploy them by running the Release workflow manually with `all`.
- **Artifacts.** Container images are tagged `:<version>` and `:sha-<git>`; deployments always pin a version and never use `:latest`. `spectrum` stays private, consumed through the workspace; publishing `@cer10ai/spectrum` to GitHub Packages is a later option if a consumer outside the monorepo appears.

Alternatives considered: **Changesets** (JavaScript only; Python would need a parallel process), **semantic-release** (assumes one package per repo), and a **single repo-wide version** (the original `v*` tag; every change releases everything and versions carry no meaning per component). See [ADR-010](adr/010-versioning-and-releases.md).

### Deployment from `main`

Only **deployables** (`site`, `motif-web`, `motif-api`, `motif-workers`) become container images and are deployed. **Libraries** (`spectrum`, later `motif-shared`) never deploy by themselves; they are bundled at build time, so a library release deploys through its dependents.

1. **Detect.** After a release PR merges, Release Please reports the released components (`paths_released`) and tags. A manual run with `all` selects every deployable.
2. **Select.** [`scripts/ci/deploy-plan.mjs`](../scripts/ci/deploy-plan.mjs) builds the deploy set: the released deployables plus the Nx dependents of any released library. A matrix job runs one build per deployable in the set.
3. **Build and publish.** Each image is built from the release commit with the lockfiles pinned (`--frozen`) and pushed to `ghcr.io/cer10ai/cer10ai-<name>:<version>` and `:sha-<git>`.
4. **Pin versions per service.** Compose uses one variable per service (`MOTIF_API_TAG`, `MOTIF_WORKERS_TAG`, `MOTIF_WEB_TAG`, `SITE_TAG`) instead of a single `TAG`, and fails if one is missing. The server keeps them in `/home/deploy/studio/versions.env`; [`infra/deploy.sh`](../infra/deploy.sh) updates only the entries for services in the deploy set and saves the previous file as `versions.env.prev`. Services outside the set keep their running version.
5. **Roll out.** Over SSH: `docker compose pull <changed>`, then `up -d --wait` for the backends (`*-api`, `*-workers`), then the web apps, then the `proxy`, followed by a Caddy config reload. API changes must stay backward compatible with the previous web build (expand, then contract), because web and API can deploy at different times.
6. **Verify and roll back.** `--wait` gates on the container healthchecks. On any failure the script restores `versions.env.prev` and re-runs `up -d`; manual rollback is the same two steps (see the [runbook](runbooks/deploy.md)).
7. **Dependencies.** Python dependencies install from `uv.lock` and JavaScript from `pnpm-lock.yaml`, both frozen, so an image's dependency set is fully determined by its release commit. Dependabot PRs go through the same affected pipeline and release as `fix(deps)` commits.

See [ADR-011](adr/011-deploy-pipeline-and-shared-proxy.md).

### Hosting: two hostnames on one VPS

`cer10.ai` and `motif.cer10.ai` share one server. A single **`proxy`** Caddy service (the stock `caddy:2-alpine` image with [`infra/Caddyfile`](../infra/Caddyfile) mounted) owns ports 80/443 and routes by hostname (`SITE_HOST`, `MOTIF_HOST`). `site` and `motif-web` are static-file images (Caddy with [`infra/static.Caddyfile`](../infra/static.Caddyfile)) on an unprivileged port behind the proxy; `motif-api` is reached at `/api` and `/auth` on the Motif hostname. Each site block keeps its own headers: the microphone permission and the strict CSP apply to `motif.cer10.ai` only, and the `motif_session` cookie stays host-only (no `Domain` attribute), so the landing site never sees it.

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| PX["proxy (Caddy)<br/>TLS for both hostnames"]
    PX -->|"cer10.ai"| SITE["site<br/>static files"]
    PX -->|"motif.cer10.ai"| WEB["motif-web<br/>static files"]
    PX -->|"motif.cer10.ai /api, /auth"| API[motif-api]
    API --> PG[("postgres")]
    WRK["motif-workers"] --> PG
    API --- VOL[("motif_storage volume")]
    WRK --- VOL
```

`postgres` (stock `postgres:17-alpine`, data in the `postgres_data` volume, not versioned through `versions.env`) holds the data and the job queue. `motif-api` and `motif-workers` share the `motif_storage` volume until an S3-compatible backend replaces it; `POSTGRES_PASSWORD` is the only new secret. The workers container is non-root, read-only, memory/CPU/pid limited and has its own healthcheck.

Locally the same stack serves `http://localhost:8080` (site) and `http://motif.localhost:8080` (Motif). A free static host for `site` remains an alternative if running it on the VPS is not worth a service.

### Working with AI assistance

- Keep `AGENTS.md` (repo root) and `.github/copilot-instructions.md` with conventions, commands, and layout so AI sessions stay consistent.
- Record each key choice as a short ADR (see [ADR index](#11-adr-index)).
- Keep modules small and typed. Each worker follows the contract below, so new capabilities are added without touching the orchestrator.

## 6. Data Model & Worker Contract

### Data model sketch

Implemented in Milestone 2 as the `project`, `asset` and `job` tables ([ADR-014](adr/014-melody-capture-pipeline.md)). `user_id` is the identity provider's `sub` claim (a string), there is no separate `USER` table while one account is allowed, and an export is a derived Asset produced by a tool job rather than its own table. `ANALYSIS` data (tempo, key, notes) lives in the derived MIDI Asset's `metadata` until the LLM agent needs more.

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    PROJECT ||--o{ ASSET : contains
    ASSET ||--o{ ASSET : "derived from"
    ASSET ||--o{ ANALYSIS : has
    PROJECT ||--o{ JOB : runs
    JOB }o--o{ ASSET : "reads/writes"
    ASSET ||--o{ EXPORT : "exported as"

    ASSET {
        uuid id
        string user_id
        string kind "audio | midi | score"
        string source "upload | capture | derived | adapter id"
        string storage_key
        json metadata
    }
    JOB {
        uuid id
        string user_id
        string tool
        string status "queued | running | succeeded | failed"
        json input
        json output
        float cost_usd
        int duration_ms
    }
```

### Worker (tool) contract

Each worker is a self-describing tool, used by both the API and the LLM agent:

```json
{
  "name": "audio_to_midi",
  "description": "Transcribe an audio asset to MIDI",
  "input_schema": { "asset_id": "uuid", "options": { "min_note_ms": 80, "quantize": "1/16", "tempo_bpm": null } },
  "output": { "asset_kind": "midi", "asset_id": "uuid" }
}
```

Rules: inputs and outputs are Assets, tools are idempotent and cache by input hash, and every call records status, duration and cost in the `JOB` table.

Implemented tools (`GET /api/capabilities` lists them with their option schemas):

| Tool | Input | Output | Options |
|------|-------|--------|---------|
| `audio_to_midi` | audio | MIDI (tempo, key, notes in `metadata`) and the normalized WAV (waveform peaks in `metadata`) | `min_note_ms` (20-1000), `quantize` (`1/4`..`1/32`), `tempo_bpm` (30-300, auto when empty) |
| `midi_to_score` | MIDI | score Assets: `pdf` and `musicxml` | `title` |
| `convert_audio` | audio | audio Asset | `format`: `wav` or `mp3` |

### Melody capture (Milestone 2)

```mermaid
sequenceDiagram
    actor U as Phone
    participant W as motif-web
    participant A as motif-api
    participant DB as PostgreSQL (job table)
    participant K as motif-workers
    U->>W: Record (MediaRecorder, wake lock), stop, review
    W->>A: POST /api/uploads (capture adapter)
    A->>DB: asset + audio_to_midi job (one transaction)
    A-->>W: project, asset, job
    W->>A: GET /api/jobs/{id}/events (SSE)
    K->>DB: claim job, report progress
    K->>K: ffmpeg normalize, pYIN, quantize, key
    K->>DB: MIDI + normalized WAV assets, job succeeded
    A-->>W: job events, then project detail
    U->>W: Adjust quantize/tempo, re-transcribe (new job)
    U->>W: Prepare PDF / WAV / MP3 (midi_to_score, convert_audio jobs)
    U->>A: Download, or drag the file into Ableton Live
```

| Endpoint | Purpose |
|----------|---------|
| `POST /api/uploads` | Multipart audio (`file`, optional `source`, `project_id`, `name`); creates the Asset and starts transcription. 413 too large, 415 unsupported, 429 too many active jobs |
| `GET /api/projects`, `GET/PATCH/DELETE /api/projects/{id}` | Takes with their assets and jobs |
| `POST /api/jobs`, `GET /api/jobs/{id}`, `GET /api/jobs/{id}/events` | Queue a tool (201, or 200 when an identical job exists), poll it, stream its progress |
| `GET /api/assets/{id}`, `GET /api/assets/{id}/content?download=1` | Metadata and file (range requests, attachment on demand) |
| `GET /api/capabilities` | Enabled adapters, upload limit and tool descriptions |

Every query filters by `user_id`, uploads are checked by extension and magic number and decoded only in the worker, and the web app records locally, keeps the recording if the upload fails, and offers upload only where recording is unavailable. Download links set `DownloadURL` drag data so Chrome on desktop can drag the file straight into Ableton Live.

## 7. Testing Strategy

| Level | Approach |
|-------|----------|
| Unit | Pure logic (format conversion, key/tempo helpers, schema validation) |
| Worker integration | Each tool runs against small golden fixtures (a few seconds of audio, a short MIDI file, a one-page score); assert on structure (notes, tempo, key), not exact bytes |
| API | Contract tests from the OpenAPI spec; auth and `user_id` scoping tests |
| External services | LLM and IDP are mocked in CI; optional manual smoke tests with real keys |
| End-to-end | A small Playwright suite: upload → analyze → export |
| Design system | Token structure and theme parity, WCAG contrast of every themed color pair, native and Figma output checks, component tests, and Stylelint on app CSS (see [Design system](#design-system)) |

## 8. Operations, Backup & Cost

- **Deployment profiles:** `local` (filesystem or MinIO, no auth wall, mock LLM optional) and `prod` (VPS + R2/B2 + OIDC). Both use the same images and environment-variable configuration.
- **Backup:** nightly `pg_dump` to object storage with retention (e.g. 14 daily, 8 weekly); enable object versioning or a bucket replica for audio; document a restore test.
- **Retention:** raw uploads and exports are kept; derived assets can be regenerated, so they can be pruned.
- **Observability:** structured logs, a `/health` endpoint, an uptime check, and per-job LLM token and GPU cost logging.

### Monthly cost and budget (estimate, verify current pricing)

Target: about **$25/month all-in**; do not exceed **$50** without a compelling reason.

| Item | Typical | Notes |
|------|---------|-------|
| Small VPS (2-4 vCPU, 4-8 GB RAM) | $6-12 | RAM matters for Demucs; the main fixed cost |
| Object storage (R2/B2, tens of GB) | $0-3 | R2 has no egress fees |
| Domain + TLS | ~$1 | TLS is free via Caddy/Let's Encrypt |
| LLM APIs (orchestration + audio understanding) | $5-8 | Mid-tier models, short prompts, cached results |
| On-demand GPU (occasional) | $0-5 | Pay per use only |
| CI/CD, registry, scanning (public repo) | $0 | |
| IDP (free-tier OIDC candidate) | $0 | Provider not yet selected |
| **Total** | **~$15-30** | |

**Spend-cap strategy**
1. Use prepaid credits or provider-side monthly spend limits for LLM and GPU services, so overruns are blocked at the source.
2. The app logs cost per job and refuses new LLM/GPU jobs at a configured limit derived from the remaining all-in budget after other costs, with alerts at 50% and 80%. Account for estimated, pending and concurrent usage; provider billing delays and services without hard caps may still cause overruns.
3. Audio generation and large-batch separation are the only features likely to approach the ceiling, so they sit behind explicit confirmation and late milestones.
4. A reason to exceed $25 (up to $50) should be a deliberate choice, e.g. a larger VPS for faster CPU processing.

## 9. Milestones

Each milestone is usable on its own, so the application is useful early and grows over time. M1 establishes the applications and shared design system; the first real use case (phone melody → sheet music/MIDI/audio) lands in M2.

| # | Milestone | Acceptance criteria |
|---|-----------|---------------------|
| M0 | Foundation | Monorepo, CI, Docker Compose, deployed behind HTTPS, OIDC login restricted to me, installable PWA on my phone |
| M1 | Applications & design system | Set up the `site` landing page and `motif-web` application shell using the shared Spectrum design system; tokens, dark/light themes, reusable components and brand assets are integrated; responsive, accessible UI and design reference are available |
| M2 | Phone melody capture | Record a melody on the phone; upload; transcription to MIDI; export MIDI, audio and PDF sheet music; download on desktop and drag into Ableton Live Lite. **Implemented** ([ADR-014](adr/014-melody-capture-pipeline.md), [Melody capture](#melody-capture-milestone-2)); transcription accuracy on real singing and the iOS wake-lock behavior are verified manually on a phone |
| M3 | Studio capture & analysis | Record via the Focusrite in the desktop browser (audio, plus MIDI from keys); tempo/key analysis; stem separation; WAV/MIDI export |
| M4 | LLM agent | Chat-driven analysis and tagging that calls worker tools; budget cap and job cost log in place |
| M5 | Sheet music import | OMR import with a review step |
| M6 | Desktop companion | System-audio capture; exports sync to Ableton folder |
| M7 | Ableton control | Optional live control through AbletonOSC (no Max for Live needed) |
| M8 | Generation | Symbolic and audio generation; optional on-demand GPU, within budget |

## 10. Risks & Open Questions

| Risk | Impact | Mitigation |
|------|--------|------------|
| **Phone limits.** No system-audio capture; iOS stops recording when the page is backgrounded or the screen locks. | Phone is for mic recording only | Wake Lock, record-then-upload, and a clear "keep screen on" prompt; verify on your phone in M2 |
| **Melody transcription accuracy.** Sung pitch is imprecise; rhythm quantization can produce unreadable notation. | Wrong notes/rhythms in sheet music | Monophonic pitch tracker, tempo/key detection, adjustable quantization, and a quick edit/preview step before export |
| **Ableton Live Lite limits.** No Max for Live; 8 tracks and 16 scenes. | No in-Live panel; few stems per project | File-based import and Remote Script control work in Lite; upgrade only if the limits block you |
| **Ableton has no cloud API** | Integration is local only | Download first, then a desktop companion |
| **CPU-only processing is slow** | Long jobs for full tracks | Async jobs with progress, caching, and optional on-demand GPU |
| **Budget overrun** | Cost above $50 | Prepaid/limited provider accounts, in-app spend cap, per-job cost logging |
| **Copyright of content and AI output** | Infringement | Private-by-default storage; no training on my data; license-check generation models |
| **OMR accuracy** on photos and complex scores | Wrong notation | Review/edit step before export |
| **Internet-exposed personal server** | Compromise | Allowlisted login, HTTPS, rate limits, sandboxed workers, automatic updates |

Open questions: which VPS size handles Demucs acceptably; which LLM provider is cheapest at acceptable tool-calling quality; whether to use a Remote Script bridge on your Live 12 Lite install (verify before M7).

## 11. ADR Index

Initial records capture proposed decisions and outstanding validation:

1. [ADR-001: Python backend with PostgreSQL-backed queue](adr/001-python-backend-postgres-queue.md)
2. [ADR-002: PWA-first frontend and later desktop companion](adr/002-pwa-first-frontend.md)
3. [ADR-003: OIDC authentication and user scoping](adr/003-oidc-and-user-scoping.md)
4. [ADR-004: Object storage and backups](adr/004-object-storage-and-backups.md)
5. [ADR-005: AI providers and budget policy](adr/005-ai-providers-and-budget.md)
6. [ADR-006: Input and output adapter interface](adr/006-input-output-adapters.md)
7. [ADR-007: Ableton Live integration](adr/007-ableton-integration.md)
8. [ADR-008: Studio monorepo, domains and naming](adr/008-studio-monorepo.md)
9. [ADR-009: Affected-only builds and caching](adr/009-affected-builds-and-caching.md)
10. [ADR-010: Versioning and releases](adr/010-versioning-and-releases.md)
11. [ADR-011: Deploy pipeline and shared proxy](adr/011-deploy-pipeline-and-shared-proxy.md)
12. [ADR-012: Spectrum design tokens with Style Dictionary](adr/012-spectrum-design-tokens.md)
13. [ADR-013: Motif UI package, native token outputs and Figma sync](adr/013-motif-ui-native-and-figma.md)
14. [ADR-014: Melody capture pipeline (job table queue, worker tools, file storage, engraving)](adr/014-melody-capture-pipeline.md)
