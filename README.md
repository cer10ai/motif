# Motif

*Motif is built by cer10 (`cer10.ai`, `cer10.dev`).*

A web/mobile/desktop application integrated with Artificial Intelligence (AI) and Digital Audio Workstations (DAW) for music creation, analysis, and experimentation.

Personal-use, hosted PWA. Design: [docs/HLD.md](docs/HLD.md). Decisions: [docs/adr/](docs/adr). Agent guidance: [AGENTS.md](AGENTS.md).

## Layout

| Path | Contents |
|------|----------|
| `apps/motif-web/` | React + TypeScript PWA (Vite), `@cer10ai/motif-web` |
| `services/motif-api/` | FastAPI API with OIDC login (uv), `cer10ai-motif-api` |
| `infra/` | Dockerfiles, Caddyfile, Docker Compose |
| `docs/` | HLD, ADRs, runbooks |

## Develop

```bash
# API (http://localhost:8000)
cd services/motif-api && uv sync && AUTH_DISABLED=true uv run uvicorn cer10ai_motif_api.main:get_app --factory --reload

# Web (http://localhost:5173, proxies /api and /auth to the API)
pnpm install && pnpm --filter @cer10ai/motif-web dev
```

Checks: `uv run pytest && uv run ruff check . && uv run pyright` in `services/motif-api/`; `pnpm lint && pnpm test && pnpm build` at the root. CI runs the same.

## Deploy

See [docs/runbooks/deploy.md](docs/runbooks/deploy.md).
