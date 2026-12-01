# ADR-010: Versioning and releases

**Status:** Accepted  
**Date:** 2026-11-30

## Context

Several components (apps, services, libraries) in two languages live in one repository and change at different rates. Today a single repo-wide `v*` tag releases everything, so versions say nothing about what changed.

## Decision

Use **independent semantic versions per component**, driven by Conventional Commits and **Release Please** in manifest mode.

- Components: `motif-web`, `motif-api`, `site`, `spectrum`, `motif-ui` (later `motif-workers`, `motif-shared`). Each has its own version, `CHANGELOG.md` and tag `<component>-v<semver>`.
- Commits use Conventional Commits with the component as scope; a PR title check enforces it. `feat` is minor, `fix` is patch, a breaking change is minor while in `0.x` and major afterwards. Dependabot uses `fix(deps)` for runtime dependencies (they release) and `chore(deps-dev)` for development ones.
- Release Please opens one release PR per component on `main`; merging creates the tag and GitHub Release. It does not follow the dependency graph, so the deploy step asks Nx for the deployables that depend on each released component and rebuilds them, tagging dependents that were not released themselves `<version>-<short sha>`.
- Container images are tagged `:<version>` and `:sha-<git>`. Deployments pin a version and never use `:latest`.
- `develop` is merged into `main` with a merge commit so individual commits stay visible to the release tooling.
- `spectrum` stays private and is consumed through the workspace.

## Alternatives

- **Changesets:** good for JavaScript, but Python would need a separate process.
- **semantic-release:** assumes one releasable package per repository.
- **Single repo-wide version:** simple, but every change releases everything and the number has no per-component meaning.

## Consequences and follow-up

Requires discipline with commit messages (mitigated by the PR title check). Release PRs add a review step before deploy, which doubles as a deliberate release gate. Pull requests opened by Release Please with `GITHUB_TOKEN` do not trigger CI, so a `RELEASE_PLEASE_TOKEN` secret (fine-grained PAT or GitHub App) is needed for required checks to run on them. Changes only under `infra/` belong to no component and do not release; deploy them with a manual Release workflow run (`all`).
