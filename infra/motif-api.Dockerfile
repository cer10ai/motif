# syntax=docker/dockerfile:1
# Build context: repository root.
FROM python:3.12-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY services/motif-api/pyproject.toml services/motif-api/uv.lock ./
COPY services/motif-api/src ./src
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev --no-editable

FROM python:3.12-slim
RUN useradd --system --no-create-home --uid 10001 app \
    && mkdir -p /data/storage && chown 10001 /data/storage
COPY --from=build /app/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER 10001
EXPOSE 8000
CMD ["uvicorn", "cer10ai_motif_api.main:get_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
