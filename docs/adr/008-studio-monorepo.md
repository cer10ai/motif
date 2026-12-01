# ADR-008: Studio monorepo, domains and naming

**Status:** Accepted  
**Date:** 2026-11-30

## Context

The repository started as `cer10ai/motif`. cer10 will have more than one product, an organization landing page and a shared frontend design system. Keeping them together makes shared code, consistent branding and cross-cutting changes simple for a one-person, AI-assisted project.

## Decision

- Rename the repository to **`cer10ai/studio`**: the monorepo for the `cer10ai` organization. Server deploy directory becomes `/home/deploy/studio`.
- **Motif** is the first product, served from **`motif.cer10.ai`**.
- A React app, **`apps/site`** (`@cer10ai/site`, image `cer10ai-site`), will be the organization landing page at **`cer10.ai`**: icon, navigation, hero banner, and links to products and services (Motif links to `motif.cer10.ai`).
- A library, **`packages/spectrum`** (`@cer10ai/spectrum`), will hold the UX design system (tokens, components, theming) and cer10.ai brand assets. It is consumed by `site`, `motif-web` and future apps, and is not deployed on its own.
- Naming: product-specific units keep the product prefix (`motif-web`, `motif-api`); org-level units are unprefixed (`site`, `spectrum`). See the HLD [naming conventions](../HLD.md#naming-conventions).
- `site` and `spectrum` were scaffolded minimally (hero banner, navigation and product list; CSS tokens, `Button`, `Logo`) to exercise the workspace, CI and deploy orchestration. The design system has since grown into a Style Dictionary token pipeline with themes and components; see [ADR-012](012-spectrum-design-tokens.md).

## Alternatives

- **One repository per product:** clean boundaries, but duplicated tooling and no shared design system without publishing it.
- **Keep the name `motif`:** misleading once other products and the landing page live in the same repository.

## Consequences and follow-up

One repository means CI and releases must scale per component; see [ADR-009](009-affected-builds-and-caching.md), [ADR-010](010-versioning-and-releases.md) and [ADR-011](011-deploy-pipeline-and-shared-proxy.md). Renaming on GitHub keeps redirects, but update the Actions environment variable `DEPLOY_PATH`, the server directory, local clones and image-name references. A product can still be lifted out later because folders carry the product prefix.
