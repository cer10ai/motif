# syntax=docker/dockerfile:1
# Build context: repository root. motif-workers depends on the motif-api package (shared database,
# storage and job-queue code), so both source trees are copied.
FROM python:3.15-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app/services/motif-workers
COPY services/motif-api/pyproject.toml /app/services/motif-api/pyproject.toml
COPY services/motif-api/src /app/services/motif-api/src
COPY services/motif-workers/pyproject.toml services/motif-workers/uv.lock ./
COPY services/motif-workers/src ./src
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev --no-editable

FROM python:3.15-slim
# ffmpeg decodes and encodes untrusted media; the container runs as a non-root user with a
# read-only root filesystem (see docker-compose.yml), so caches live under /tmp.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --no-create-home --uid 10001 app \
    && mkdir -p /data/storage && chown 10001 /data/storage
COPY --from=build /app/services/motif-workers/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1 HOME=/tmp \
    NUMBA_CACHE_DIR=/tmp/numba MPLCONFIGDIR=/tmp/matplotlib
USER 10001
CMD ["python", "-m", "cer10ai_motif_workers"]
