# ADR-009: Affected-only builds and caching

**Status:** Accepted  
**Date:** 2026-11-30

## Context

The monorepo mixes TypeScript (pnpm) and Python (uv) projects, and will grow. Running every check on every change wastes free CI minutes and slows feedback. Shared libraries (`spectrum`, `motif-shared`) mean a change must also select the projects that depend on it.

## Decision

Adopt **Nx** for the task graph, affected detection and computation caching.

- JavaScript projects expose their `package.json` scripts as targets; Python projects wrap `uv run ruff`, `pyright` and `pytest` in `project.json`. Targets are `lint`, `typecheck`, `test` and `build`. Project names and tags are set under `nx` in `package.json`; `deployable` marks what ships as an image.
- JavaScript edges are inferred from `workspace:*`. `infra/` is an Nx project that every deployable depends on, so Dockerfile, Caddyfile and Compose changes rebuild all deployables. The future OpenAPI edge from `motif-api` to `motif-shared` will use `implicitDependencies`.
- CI runs `nx affected` against the merge base on pull requests and the last successful run on `develop` and `main`. A nightly (and manual) run executes everything with `--skip-nx-cache`.
- The Nx cache is restored with `actions/cache`; Nx Cloud stays disabled. A remote cache is optional later.
- Existing uv, pnpm and BuildKit (`type=gha`) caches stay; Docker builds run only for affected deployables.
- Generated build output is an input to other projects' checks: `lint`, `typecheck` and `test` depend on `^build` (`nx.json`), so a library such as `spectrum` builds its generated tokens before its dependents are checked ([ADR-012](012-spectrum-design-tokens.md)).
- One aggregate `ci-gate` job is the only required status check, so skipped jobs cannot block merges.
- Once `motif-shared` exists, CI will fail when the generated OpenAPI client is stale.

## Alternatives

- **Turborepo:** simpler, but understands only the JavaScript graph.
- **`dorny/paths-filter` only:** no dependency graph, so library changes do not select dependents. Acceptable as an interim step before Nx is adopted.
- **Bazel/Pants:** powerful and polyglot, but heavy for one developer.

## Consequences and follow-up

Adds one dev dependency and a `project.json` per project. Wrong declared inputs cause false cache hits, so inputs (lockfiles, Dockerfiles, configs) must be declared and the nightly uncached run watches for drift. Reassess a remote cache if CI time grows.
