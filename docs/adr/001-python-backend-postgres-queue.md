# ADR-001: Python backend and PostgreSQL-backed queue

**Status:** Proposed  
**Date:** 2026-11-27

## Context

The application needs responsive requests and background audio processing for a single user on a small host. Python provides access to the proposed audio and machine-learning tools, while operational complexity and cost should remain low.

## Decision

Use FastAPI for the API, separate Python workers for audio processing, and PostgreSQL for application data and the job queue. Deploy them as containers on one host. Evaluate a PostgreSQL-backed queue such as Procrastinate before selecting a specific library.

Jobs record their status, inputs, outputs, duration and applicable costs. Workers handle untrusted media under resource limits; long-running work does not run in request handlers. Retries must be safe, with idempotent handlers and explicit failure reporting.

## Alternatives

- **TypeScript API with Python workers:** shared frontend language, but another runtime and service boundary.
- **Celery with Redis:** mature queue tooling, but adds a broker to operate.
- **Managed serverless jobs:** less server maintenance, but more operational and provider complexity.

## Consequences and follow-up

The database and workers can run on one host without a separate broker, but database availability affects the queue as well as the API. Validate queue recovery, job concurrency, and CPU and memory requirements on the chosen host before relying on this design.
