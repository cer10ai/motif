# Motif

*Motif is built by cer10 (`cer10.ai`, `cer10.dev`).*

A web/mobile/desktop application integrated with Artificial Intelligence (AI) and Digital Audio Workstations (DAW) for music creation, analysis, and experimentation.

Personal-use, hosted PWA. Design: [docs/HLD.md](docs/HLD.md). Decisions: [docs/adr/](docs/adr). Agent guidance: [AGENTS.md](AGENTS.md).

## Layout

| Path | Contents |
|------|----------|
| `apps/web/` | React + TypeScript PWA (Vite) |
| `services/api/` | FastAPI API with OIDC login (uv) |
| `infra/` | Dockerfiles, Caddyfile, Docker Compose |
| `docs/` | HLD, ADRs, runbooks |

## Develop

```bash
# API (http://localhost:8000)
cd services/api && uv sync && AUTH_DISABLED=true uv run uvicorn cer10_api.main:get_app --factory --reload

# Web (http://localhost:5173, proxies /api and /auth to the API)
pnpm install && pnpm --filter @cer10ai/web dev
```

Checks: `uv run pytest && uv run ruff check . && uv run pyright` in `services/api/`; `pnpm lint && pnpm test && pnpm build` at the root. CI runs the same.

## Deploy

See [docs/runbooks/deploy.md](docs/runbooks/deploy.md).
