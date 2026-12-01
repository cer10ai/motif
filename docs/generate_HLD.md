# Generate an HLD

## Goal

Generate a High Level Design (HLD) for a web/mobile/desktop application that is integrated with Artificial Intelligence (AI) and Digital Audio Workstations (DAW) for music creation, analysis, and experimentation.

## Application Requirements

### 1. Inputs

The application should import the following formats:

1. System audio input
2. Audio interface such as Focusrite
3. Audio file upload (.wav, .mp3, .mp4)
4. MIDI file upload
5. Sheet music (.pdf, .jpg, .png)

### 2. Outputs

The application should export the following formats:

1. Audio file (.wav, .mp3, .mp4)
2. MIDI file
3. Sheet music (.pdf)

### 3. Connectivity

The application should connect to the following services:

1. AI/LLM for analysis, categorization, generation, tool-calling
2. DAWs (Abelton) to use the exported content in an audio project
3. Storage/databases for generated content

### 4. Extensibility

The architecture must make it easy to adopt, modify and scale without changing the core.

1. Additional input sources
2. Additional output formats
3. Additional external connections

### 5. Security

1. HTTPS
2. Login/logout
3. Session management - expiration
4. Identity provider (IDP) integration

## Scale & Constraints

This application is for personal use and is not intended to be sold or subscribed to by customers. However, the ability to extended the application's existing login mechanism to support multiple users should be easy to adopt.

1. Single user (me), a handful of concurrent jobs, and one small server. Design for "start simple, grow later" rather than for horizontal scale.
2. Total monthly run cost (hosting, storage, LLM/AI, everything) targets about $25 and must not exceed $50 without a very compelling reason. Include a spend-cap strategy. Pay-per-use services are preferred over always-on ones (especially GPU).
3. No GPU is assumed to be available. CPU processing is acceptable for background jobs; on-demand rented GPU is optional.
4. Free options are preferred for the identity provider (IDP). There is no existing IDP preference.
5. For AI, use the optimal provider(s) for music/audio tasks within the budget; they do not need to be a single vendor.

## Deployment & Usage

1. The application is **hosted** (not local-only) and must be usable from my **phone** as well as a desktop browser.
2. Phone is for recording audio with the built-in mic (e.g. sing a melody), upload, review, playback, and download. The key phone workflow is: record a melody, transcribe it to sheet music, MIDI and audio, then import the results into Ableton later from the desktop. A phone does not need to connect to the Focusrite.
3. Desktop is for studio recording through the Focusrite (mics, keys, bass, and MIDI from keys), system-audio capture, and the DAW (Ableton) bridge. Call out any requirement that cannot work on a phone.
4. Deployment is a single Docker Compose stack on one small VPS (or equivalent) behind HTTPS. The same code must also run locally for development.

## Environment

1. Primary desktop: macOS (laptop/desktop), Ableton Live 12 Lite (willing to upgrade to whichever edition the integration requires; state which, if any), Focusrite audio interface connected to the laptop/desktop.
2. Primary language skills to favor: Python and TypeScript.

## Development Approach

The application source code will be in a monorepo hosted on Github using the public open source CICD capabilities.

1. CI/CD uses free GitHub Actions: lint, test, build container images, and deploy. Because the monorepo holds several products and stacks, CI runs only affected projects (Nx, with caching), versions are independent per component (Conventional Commits + Release Please), and merges to `main` deploy only the released deployables at pinned per-service versions. `develop` is the integration branch and does not deploy.
2. Because the repository is public: no secrets or copyrighted media in the repo, secrets live in GitHub Actions/host environment variables, and test fixtures must be self-made or public domain/CC0.
3. The application will be built incrementally by me with AI assistance. Prefer small vertical slices that are each usable end-to-end.
4. The HLD must support AI-assisted development: a consistent monorepo layout, typed interfaces, a documented job/tool contract for workers, and architecture decision records (ADRs) for key choices.
5. Include a lightweight testing strategy (small golden audio/MIDI/score fixtures, unit tests, integration tests per worker, mocked external services).
6. Monorepo: the repository is `cer10ai/studio`, the monorepo for the `cer10ai` organization. The first product is `motif`, deployed to `motif.cer10.ai`. A React app (`apps/site`) will be the organization landing page at `cer10.ai` (icon, navigation, hero banner, links to products and services). A package `packages/spectrum` (`@cer10ai/spectrum`) will be the UX design system and hold brand assets: W3C DTCG design tokens built with Style Dictionary into CSS, JSON and TypeScript (core, semantic, product and component layers; dark and light themes; `--c10-*` and `--motif-*` names), React components (icons, inputs, dialog), native (Swift, Kotlin) and Figma token outputs, and the brand kit. Motif-specific components (transport, waveform, meter, piano roll) live in `packages/motif-ui` (`@cer10ai/motif-ui`). The HLD must describe it and its accessibility gates. The HLD must cover build caching and affected-only builds on PRs, `develop` and `main`; version and release management; and how merges to `main` deploy the right apps, packages and services at the right versions.
7. Naming conventions (the HLD must include and follow these):
   1. Primary organization name: `cer10`. Monorepo: `studio`.
   2. Top-level domains: `.ai` for products that integrate with AI (`cer10.ai`); `.dev` for development, software libraries, coding utilities and developer experience (`cer10.dev`). Products use subdomains (`motif.cer10.ai`).
   3. npm packages: scope `@cer10ai`, then product (`motif`), then area (`web`, `api`, ...). Example: `@cer10ai/motif-web`. Org-level packages drop the product: `@cer10ai/spectrum`, `@cer10ai/site`.
   4. Services (deployables, images, Python distributions): `cer10ai-<product>-<area>`. Example: `cer10ai-motif-api`. Org-level deployables: `cer10ai-<name>`.
   5. Workspace folders: top-level folders have no org prefix (`apps/`, `docs/`, `infra/`, `services/`, `packages/`). Product-specific apps and services directly below them are prefixed with the product name so multiple products can share the repo or be moved out easily. Examples: `apps/motif-web/`, `services/motif-api/`. Org-level units are unprefixed: `apps/site/`, `packages/spectrum/`.

## Content & Legal Stance

Content processed is my own or licensed to me, stays private, and is never shared or used for model training. Where a requirement conflicts with a third-party service's terms, flag it and propose a compliant alternative.

## Non-Goals

There is no need to consider the following:

1. Billing/subscriptions
2. Public sharing
3. Real-time collaboration
4. Native mobile app store release.

## Recommendations

Please recommend all aspects of the technology stack required including:

1. Frontend technology stack: What type of frontend technologies should be used to generate the ideal user interface for mobile/web/desktop?
2. Backend technology stack: What type of backend technologies should be used for the optimal, performant, user experience?
3. AI/LLM technology stack: What type of AI/LLM libraries should be used for the optimal, accurate completion of the task?
4. Storage/databases technology stack: What type of storage/databases should be used in the workflow?

## Task

Based on the above material complete the following:

1. Generate a High Level Design (HLD) for a web/mobile/desktop application that fulfills all the [requirements](#requirements) and outlines the [recommendations](#recommendations).
2. Include the top three recommendations with a brief summary, a pro/con list as well as any diagrams to clarify complex integrations or data-flows.
3. The HLD should not be overly complex, verbose or lengthy. It is meant to be high-level, concise, and expandable should a given area/topic/section need more elaboration at a later date.
4. The HLD should be markdown file(s) placed at the root of this repository in the `docs` directory.
5. In addition to the architecture and recommendations, the HLD should include:
   1. Scale/deployment profile
   2. Security/auth
   3. Monorepo layout and CI/CD
   4. Data model sketch
   5. Worker job/tool contract
   6. Testing strategy
   7. Backup/retention policy
   8. Rough monthly cost estimate
   9. Milestone roadmap with acceptance criteria: M0 Foundation; M1 Applications & design system (set up the site and Motif applications with Spectrum); M2 Phone melody capture; M3 Studio capture & analysis; M4 LLM agent; M5 Sheet music import; M6 Desktop companion; M7 Ableton control; M8 Generation
   10. non-goals
   11. Risks
   12. ADR index
   13. Any other key requirements overlooked to accomplish the [goal](#goal)
