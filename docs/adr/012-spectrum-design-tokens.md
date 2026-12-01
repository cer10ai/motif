# ADR-012: Spectrum design tokens with Style Dictionary

**Status:** Accepted  
**Date:** 2026-11-30

## Context

[ADR-008](008-studio-monorepo.md) introduced `packages/spectrum` as the shared design system and scaffolded it with a few hand-written `--spectrum-*` CSS variables. The design work since then (Aperture Flow brand kit, primitive/semantic/product token set, dark and light themes, Motif domain colors) was delivered as hand-written CSS, which cannot be validated, tested for accessibility, or reused outside the browser. cer10 will have several products (Motif first, later a knowledge and a notebook app), a possible Tauri desktop companion, and design-tool hand-off, so the tokens need a single, tool-neutral source of truth.

## Decision

**Source of truth: W3C DTCG 2025.10 token files** in `packages/spectrum/tokens/`, built with **Style Dictionary v5**.

- Layers: **core** (primitives: color scales, type, space, radius, motion, z-index, brand palette) → **semantic** (`bg`, `text`, `border`, `brand`, `accent`, `ai`, status colors, shadow, focus, density) → **product** (`products/<product>/`: accent override and domain tokens) → **component** (CSS authored in `src/styles/`, consuming only tokens). Components never name a product or a theme.
- Values use DTCG types (`color` objects with `hex` fallback, `dimension`/`duration` objects, `cubicBezier`, `fontFamily`, `shadow`, `gradient`). References (`{color.teal.300}`) are kept as `var()` in the CSS output, so themes and products only redeclare what changes.
- Themes are separate files that define the same paths (`dark`, `light`). A test enforces parity; a product's light file may only override what its dark file defines.
- **CSS output** uses cascade layers (`c10.reset, c10.tokens, c10.base, c10.components`), so application CSS always wins without specificity fights. Selectors: dark is the default (`:root, [data-theme="dark"]`); `[data-theme="light"]` and, for `data-theme` unset, `@media (prefers-color-scheme: light)`; `[data-density]`; `@media (prefers-reduced-motion)`; `[data-product="<name>"]`. Aliases are redeclared on `[data-theme]` and `[data-product]` because custom properties resolve at the element that declares them.
- **Naming:** org-level tokens are `--c10-*`; a product's own tokens are `--motif-*`. These are the names the design specification already published, and the old `--spectrum-*` names are removed (the package is private, so no aliases).
- **Outputs** (`pnpm --filter @cer10ai/spectrum build`, to `dist/`, git-ignored and Nx-cached): `css/tokens.css`, `css/styles.css` (tokens, base and components), `css/products/motif.css`; resolved JSON per theme and product (`json/tokens.<view>.json`); typed `ts/tokens.ts` (`cssVar('bg.canvas')`). Native outputs (Swift, Kotlin) and Figma/Tokens Studio sync are not implemented; the DTCG source is importable by those tools when needed.
- **Quality gates:** broken or circular references fail the build; Vitest checks source structure and WCAG 2.2 AA contrast of the semantic text, status, focus and border pairs in every theme and product theme; Stylelint (`@cer10ai/spectrum/stylelint`) forbids literal colors and unknown `--c10-*`/`--motif-*` variables in app and package CSS.
- **Components** in `@cer10ai/spectrum`: `Button`, `Panel`, `Logo`, `ProvenanceBadge`, `ThemeToggle`; Motif components (`Transport`, `Waveform`, `AudioMeter`) in the `@cer10ai/spectrum/motif` subpath rather than a new `motif-ui` package, to avoid a new workspace unit before it is needed. They can move to `packages/motif-ui` when they grow.
- **Theming runtime:** `system | light | dark` stored in `localStorage` (`c10-theme`), applied as `data-theme`. An external blocking script (`theme/init.js`, emitted with a content hash) sets it before first paint and works under the existing `default-src 'self'` CSP. A Vite plugin (`@cer10ai/spectrum/vite`) injects it, the light and dark `theme-color` metas and the favicons from the brand kit, and ships the PWA icons.
- **Fonts** (Space Grotesk, Inter, JetBrains Mono) are self-hosted variable Latin subsets from `@fontsource-variable/*`, imported through `@cer10ai/spectrum/fonts.css`, and precached by the PWA.
- **Brand kit:** `brand/` holds assets only (logos, icons, favicons, avatars, marketing, exports, guidelines). Its legacy token file is replaced by `tokens/core/brand*.tokens.json`. Assets are exported as `@cer10ai/spectrum/brand/*`.
- **Monorepo wiring:** `spectrum` has a cached `build` target; `lint`, `typecheck` and `test` of every project depend on `^build` (so generated tokens exist), Dockerfiles build with `pnpm --filter <app>... build`, and the `site` app serves a generated token and component reference at `/design/`.

## Alternatives

- **Hand-written CSS only** (the starting point): no validation, no contrast tests, no non-web outputs, and drift between themes goes unnoticed.
- **Tailwind or a CSS-in-JS system (vanilla-extract, Panda):** ties tokens to a styling runtime or toolchain; custom properties already work across React, Lit and Shadow DOM, and the Tauri companion.
- **Figma variables or Tokens Studio as the source:** adds a paid or external system of record for a one-person project. DTCG files remain importable if design-tool sync is wanted later.
- **A separate `@cer10ai/spectrum-brand` package:** two workspace units to version for one asset folder with no code.

## Consequences and follow-up

- Apps need the generated `dist/` before they type-check, lint or run. Nx does this; `pnpm dev` in an app builds spectrum first. Use the root scripts (`pnpm run check`).
- A `spectrum` token change is visible to every app, so it triggers their checks and redeploys through the existing affected-build and release flow ([ADR-009](009-affected-builds-and-caching.md), [ADR-010](010-versioning-and-releases.md)).
- Contrast tests found real gaps that were fixed: Motif track and meter colors had no light-theme values. The dark pressed accent was 4.48:1, so it now uses a new half step, `violet.450`, at 4.65:1.
- Not yet done and left for later milestones: an icon set (the brand calls for Lucide-style outlines), additional components (inputs, dialogs, piano roll), visual regression or Storybook (would need approval as a heavy dependency), brand wordmark in Space Grotesk instead of the outlined Inter placeholder, and non-web token outputs.

**Update:** the Motif components moved to `packages/motif-ui` and native outputs, Figma sync, an icon set, form controls and a dialog were added in [ADR-013](013-motif-ui-native-and-figma.md); that record supersedes the component placement and the "not yet done" list above.
