# ADR-014: Melody capture pipeline (job table queue, worker tools, file storage, engraving)

**Status:** Accepted for Milestone 2

**Date:** 2026-12-01

## Context

Milestone 2 delivers the first real use case: record a melody on the phone, upload it, get MIDI, audio and PDF sheet music, then import into Ableton Live from the desktop. It needs a database, a job queue, object storage, audio workers and an engraving path, all on the single-VPS budget ([ADR-001](001-python-backend-postgres-queue.md), [ADR-004](004-object-storage-and-backups.md), [ADR-006](006-input-output-adapters.md)).

## Decision

- **Data and queue:** SQLAlchemy models (`project`, `asset`, `job`) with Alembic migrations, PostgreSQL in prod and SQLite for local runs and tests. The `job` table is the queue: a worker claims the oldest `queued` row with a conditional `UPDATE ... WHERE status = 'queued'`, reports progress and a heartbeat, and records status, duration and cost on the same row. Stale `running` jobs are queued again (three attempts). Identical requests (same tool, asset and options) reuse the existing queued, running or succeeded job, so tools are idempotent and cached by input hash. This settles the "evaluate Procrastinate" follow-up in ADR-001 for now: one worker needs no extra dependency, and the table is the `JOB` record the HLD already requires. Revisit when scheduling, priorities or several workers need more than polling.
- **Workers:** `services/motif-workers` (`cer10ai-motif-workers`) holds the tools as plain functions over local files (`audio_to_midi`, `midi_to_score`, `convert_audio`) plus a runner that dispatches queued jobs by tool name. It depends on the `cer10ai-motif-api` package for the models, storage and queue code, so the schema has one owner. The API describes each tool (name, description, option schema) in `tools.py`; the same descriptions will serve the LLM agent in M4. Workers run as a separate non-root container with a read-only filesystem, memory/CPU/pid limits and `ffmpeg`; the API never decodes or parses uploaded media (it only checks the extension and magic number).
- **Adapters:** `upload` and `capture` input adapters and a `download` output adapter are registered by id in `adapters.py` and enabled with `INPUT_ADAPTERS` / `OUTPUT_ADAPTERS`. Assets record the adapter id as `source`.
- **Storage:** `FileStorage` keeps files on a Compose volume under `<user>/<project>/<asset>/<file>` behind a small interface. The API streams downloads with range support so iOS can play them. An S3-compatible backend (R2/B2, presigned URLs) is the ADR-004 follow-up and is not part of M2.
- **Transcription:** pYIN (librosa) for monophonic pitch, note segmentation, tempo estimation, grid quantization and Krumhansl-Schmuckler key estimation. Quantization, tempo and minimum note length are options, and a re-transcribe action covers the "quick edit/preview step" from the HLD risk list. Basic Pitch (polyphony) is deferred to the milestone that needs it.
- **Sheet music:** MIDI to MusicXML with music21, engraved to SVG with Verovio and written as PDF with svglib and reportlab. All pure Python wheels, so the worker image needs only `ffmpeg` as a system package.
- **Progress:** the API streams a job's state as Server-Sent Events by polling the row; the web app falls back to polling.
- **Limits:** per-user cap on queued plus running jobs (`MAX_ACTIVE_JOBS`), upload size limit enforced by Caddy (110 MB) and the API (`MAX_UPLOAD_BYTES`), maximum audio duration in the worker. Jobs log duration and `cost_usd` (always 0 until paid providers arrive in M4).

## Alternatives

- **Procrastinate or Celery now:** more features (retries, scheduling, LISTEN/NOTIFY), but another dependency and migration path before one is needed.
- **Workers inside the API image:** fewer images, but heavy audio dependencies in the internet-facing process and no separate resource limits.
- **LilyPond or MuseScore CLI for PDF:** better engraving, but hundreds of MB of system packages in the image. Verovio output is adequate for melody lead sheets; revisit if it is not.
- **Basic Pitch first:** handles polyphony, but its model is heavier and less accurate for a single sung line than pYIN with segmentation.
- **S3 storage in M2:** matches production plans, but adds credentials and a client library for a single user on one VPS; the interface keeps it a small change later.

## Consequences and follow-up

- Verovio and svglib are LGPL licensed; they are used unmodified as libraries. Check the terms again before distributing the images.
- Accuracy on real singing is only validated manually on a phone (the HLD risk), not by the synthetic CI fixtures.
- PostgreSQL has no automated backup yet; add the nightly `pg_dump` from the HLD operations section before relying on the data.
- The worker polls once a second; this is fine for one worker and a handful of jobs.
