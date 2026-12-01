# Copilot instructions for Studio (cer10ai org)

Full guidance is in [AGENTS.md](../AGENTS.md); the architecture is in [docs/HLD.md](../docs/HLD.md). Read them before non-trivial changes. This file lists the rules that matter most.

## Context

- `studio` is the cer10ai monorepo. First product: **Motif** at `motif.cer10.ai`. Also present: `apps/site` (cer10.ai landing page, minimal scaffold) `packages/spectrum` (`@cer10ai/spectrum`: DTCG design tokens built with Style Dictionary, themes, React components, brand kit) and `packages/motif-ui` (Motif components). Do not create further packages, apps or services until asked.
- Motif: personal-use, hosted PWA (phone + desktop) that combines AI with Ableton Live: record, transcribe to MIDI/sheet music/audio, export, import into the DAW.
- Stack: React + TypeScript PWA; Python FastAPI API and workers; Postgres-backed queue; S3-compatible object storage; hosted LLM plus self-hosted audio models; Docker Compose on one VPS.
- The repo is in the design phase. Do not assume folders, scripts or commands exist; check first.

## Always

- Model everything as an **Asset** (audio, midi, score). Workers are self-describing, idempotent tools: Assets in, Assets out.
- Add new inputs, outputs and service connections as **adapters** registered in configuration; never hard-code them in core code.
- Scope every row and storage key by `user_id` and filter every query by it.
- Run audio processing as queued jobs and parse untrusted files only in worker containers.
- Use dedicated audio models (pYIN/CREPE, Basic Pitch, Demucs, Essentia) for audio work; use the LLM for reasoning and orchestration only.
- Log per-job cost and respect the monthly spend limit (target $25, ceiling $50).
- Keep changes small, typed and tested. Python: type hints, `ruff`, `pytest`. TypeScript: `strict`, ESLint, Vitest.
- Use Conventional Commits with the component as scope (`feat(motif-api): ...`); releases are per component (`<component>-v<semver>`), and only deployables ship, libraries ship through their dependents.
- Read configuration and secrets from environment variables.
- Style from Spectrum tokens (`--c10-*`, `--motif-*`) defined in `packages/spectrum/tokens/*.tokens.json`; never hard-code colors or edit `dist/`. Keep `dark` and `light` in parity, add contrast tests for new themed pairs, and label AI content with text or an icon, not color alone.

## Never

- Add third-party font/CSS CDNs or inline scripts (CSP is `default-src 'self'`).
- Commit secrets, API keys or personal data. Use `.env.example` with placeholders.
- Commit copyrighted audio, MIDI or scores; fixtures must be self-made or CC0 (the repo is public).
- Call paid or third-party APIs from automated tests; mock them.
- Add connectors to third-party content services without an ADR recording the terms-of-service review.
- Remove `user_id` scoping, the adapter/tool contracts or the spend limits.

## Ask first

Changing the stack, a provider, a public API or the data model; adding a package, app or service (including `site`, `spectrum` and `motif-ui`), a heavy dependency or a new Compose service; anything that raises monthly cost.

## Docs

Update [docs/HLD.md](../docs/HLD.md), [AGENTS.md](../AGENTS.md) or an ADR in `docs/adr/` when a change affects them.
