# Motif – High Level Design (HLD)

> **Naming:** the product is **Motif**; `cer10` is the organization (GitHub repo `cer10ai/motif`, domains `cer10.ai` and `cer10.dev`). Identifiers follow the [naming conventions](#naming-conventions) in section 5.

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
        PROXY[Reverse proxy + TLS]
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
| Frontend | React + TypeScript PWA (phone-first); Tauri companion later |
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

```text
motif/            # GitHub: cer10ai/motif
├── apps/
│   ├── motif-web/        # React + TS PWA            (@cer10ai/motif-web)
│   └── motif-companion/  # Tauri desktop companion (later)
├── services/
│   ├── motif-api/        # FastAPI                   (cer10ai-motif-api)
│   └── motif-workers/    # audio/ML job handlers (one module per tool)
├── packages/
│   └── motif-shared/     # API types / OpenAPI client, job schemas (@cer10ai/motif-shared)
├── infra/                # docker-compose, Caddyfile, Dockerfiles, deploy scripts
├── fixtures/             # small self-made / CC0 audio, MIDI, score samples
└── docs/                 # HLD, ADRs (docs/adr/), runbooks
```

Tooling: pnpm workspaces for TypeScript, `uv` for Python, and an OpenAPI-generated client so frontend and backend types stay in sync.

### Naming conventions

1. **Organization:** `cer10`.
2. **Top-level domains:** `.ai` for products that integrate with AI (`cer10.ai`); `.dev` for development, software libraries, coding utilities and developer experience (`cer10.dev`).
3. **npm packages:** `@<org-scope>/<product>-<area>`, scope `@cer10ai`, product `motif`, area `web`, `ui`, `api`, etc. Example: `@cer10ai/motif-web`.
4. **Services (deployables, container images, Python distributions):** `<org>-<product>-<area>`, org `cer10ai`. Examples: `cer10ai-motif-api`, `cer10ai-motif-services`. Python import packages use underscores (`cer10ai_motif_api`). Container images are published as `ghcr.io/<owner>/cer10ai-<product>-<area>`.
5. **Workspace folders:** top-level folders carry no org prefix (`apps/`, `docs/`, `infra/`, `services/`, `packages/`). Application, service and package folders directly below them are prefixed with the product name (`apps/motif-web/`, `services/motif-api/`) so several products can share the repo, or one can be lifted into its own repo. Shared, product-agnostic folders (`infra/`, `docs/`, `fixtures/`) stay unprefixed; product-specific files inside them are prefixed (`infra/motif-api.Dockerfile`).
6. **Compose services:** `<product>-<area>` (`motif-api`, `motif-proxy`); the Compose project is the org (`cer10ai`), so containers are named `cer10ai-motif-api-1`.
7. **Repository and environments:** GitHub org `cer10ai`, repository `motif` (`https://github.com/cer10ai/motif`); server deploy directory `/home/deploy/motif`. Image names use the org prefix `cer10ai-`, not the repository name.
8. **User-facing name:** the product name only (**Motif**), never the org identifiers (page title, PWA name, session cookie `motif_session`).

### CI/CD (free GitHub Actions)

```mermaid
flowchart LR
    PR[Pull request] --> CI["CI: lint, type-check, unit + integration tests"]
    CI --> SCAN["Dependabot, CodeQL, secret scanning"]
    TAG[Tag / merge to main] --> BUILD[Build container images]
    BUILD --> GHCR[(GitHub Container Registry)]
    GHCR --> DEPLOY[Deploy over SSH: compose pull + up]
```

- Runners have no GPU and limited time, so CI tests use short fixtures and mock the LLM and external APIs.
- The repository is public: never commit secrets or copyrighted media; fixtures must be self-made or CC0.

### Working with AI assistance

- Keep `AGENTS.md` (repo root) and `.github/copilot-instructions.md` with conventions, commands, and layout so AI sessions stay consistent.
- Record each key choice as a short ADR (see [ADR index](#11-adr-index)).
- Keep modules small and typed. Each worker follows the contract below, so new capabilities are added without touching the orchestrator.

## 6. Data Model & Worker Contract

### Data model sketch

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
        uuid user_id
        string kind "audio | midi | score"
        string source "upload | capture | derived | adapter id"
        string storage_key
        json metadata
    }
    JOB {
        uuid id
        uuid user_id
        string tool
        string status
        json input
        json output
    }
```

### Worker (tool) contract

Each worker is a self-describing tool, used by both the API and the LLM agent:

```json
{
  "name": "audio_to_midi",
  "description": "Transcribe an audio asset to MIDI",
  "input_schema": { "asset_id": "uuid", "options": { "min_note_ms": 50 } },
  "output": { "asset_kind": "midi", "asset_id": "uuid" }
}
```

Rules: inputs and outputs are Assets, tools are idempotent and cache by input hash, and every call records status, duration and cost in the `JOB` table.

## 7. Testing Strategy

| Level | Approach |
|-------|----------|
| Unit | Pure logic (format conversion, key/tempo helpers, schema validation) |
| Worker integration | Each tool runs against small golden fixtures (a few seconds of audio, a short MIDI file, a one-page score); assert on structure (notes, tempo, key), not exact bytes |
| API | Contract tests from the OpenAPI spec; auth and `user_id` scoping tests |
| External services | LLM and IDP are mocked in CI; optional manual smoke tests with real keys |
| End-to-end | A small Playwright suite: upload → analyze → export |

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

Each milestone is usable on its own, so the application is useful early and grows over time. The first real use case (phone melody → sheet music/MIDI/audio) lands in M1.

| # | Milestone | Acceptance criteria |
|---|-----------|---------------------|
| M0 | Foundation | Monorepo, CI, Docker Compose, deployed behind HTTPS, OIDC login restricted to me, installable PWA on my phone |
| M1 | Phone melody capture | Record a melody on the phone; upload; transcription to MIDI; export MIDI, audio and PDF sheet music; download on desktop and drag into Ableton Live Lite |
| M2 | Studio capture & analysis | Record via the Focusrite in the desktop browser (audio, plus MIDI from keys); tempo/key analysis; stem separation; WAV/MIDI export |
| M3 | LLM agent | Chat-driven analysis and tagging that calls worker tools; budget cap and job cost log in place |
| M4 | Sheet music import | OMR import with a review step |
| M5 | Desktop companion | System-audio capture; exports sync to Ableton folder |
| M6 | Ableton control | Optional live control through AbletonOSC (no Max for Live needed) |
| M7 | Generation | Symbolic and audio generation; optional on-demand GPU, within budget |

## 10. Risks & Open Questions

| Risk | Impact | Mitigation |
|------|--------|------------|
| **Phone limits.** No system-audio capture; iOS stops recording when the page is backgrounded or the screen locks. | Phone is for mic recording only | Wake Lock, record-then-upload, and a clear "keep screen on" prompt; verify on your phone in M1 |
| **Melody transcription accuracy.** Sung pitch is imprecise; rhythm quantization can produce unreadable notation. | Wrong notes/rhythms in sheet music | Monophonic pitch tracker, tempo/key detection, adjustable quantization, and a quick edit/preview step before export |
| **Ableton Live Lite limits.** No Max for Live; 8 tracks and 16 scenes. | No in-Live panel; few stems per project | File-based import and Remote Script control work in Lite; upgrade only if the limits block you |
| **Ableton has no cloud API** | Integration is local only | Download first, then a desktop companion |
| **CPU-only processing is slow** | Long jobs for full tracks | Async jobs with progress, caching, and optional on-demand GPU |
| **Budget overrun** | Cost above $50 | Prepaid/limited provider accounts, in-app spend cap, per-job cost logging |
| **Copyright of content and AI output** | Infringement | Private-by-default storage; no training on my data; license-check generation models |
| **OMR accuracy** on photos and complex scores | Wrong notation | Review/edit step before export |
| **Internet-exposed personal server** | Compromise | Allowlisted login, HTTPS, rate limits, sandboxed workers, automatic updates |

Open questions: which VPS size handles Demucs acceptably; which LLM provider is cheapest at acceptable tool-calling quality; whether to use a Remote Script bridge on your Live 12 Lite install (verify before M6).

## 11. ADR Index

Initial records capture proposed decisions and outstanding validation:

1. [ADR-001: Python backend with PostgreSQL-backed queue](adr/001-python-backend-postgres-queue.md)
2. [ADR-002: PWA-first frontend and later desktop companion](adr/002-pwa-first-frontend.md)
3. [ADR-003: OIDC authentication and user scoping](adr/003-oidc-and-user-scoping.md)
4. [ADR-004: Object storage and backups](adr/004-object-storage-and-backups.md)
5. [ADR-005: AI providers and budget policy](adr/005-ai-providers-and-budget.md)
6. [ADR-006: Input and output adapter interface](adr/006-input-output-adapters.md)
7. [ADR-007: Ableton Live integration](adr/007-ableton-integration.md)
