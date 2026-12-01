# cer10.ai — Spectrum Design System v0.1

## 1. Brand direction

Human creativity. Amplified by intelligence. Create · Explore · Connect · Discover.

cer10.ai creates personal, creative and artistic AI-integrated products. Motif is a web/mobile/desktop application integrated with AI and DAWs for music creation, analysis and experimentation. Future products include connected notes (Obsidian-like) and a Jupyter-like notebook for variations, semantic analysis and tagging.

Spectrum is a working name inspired by sound, light and human expression. The aesthetic combines the sophistication of Linear, creative functionality of Ableton Live, connected thinking of Obsidian and experimental AI tools without directly imitating them.

![Brand](images/brand.svg)

| Characteristic | Design expression |
|---|---|
| Creative | Expressive accents, fluid shapes, generative patterns |
| Intelligent | Precise typography, structured layouts, meaningful interactions |
| Human | Warm undertones, approachable language, tactile controls |
| Experimental | Modular workspaces, interconnected content, flexible canvases |
| Professional | Restrained color, high contrast, consistency |

## 2. Core palette

![Palette](images/palette.svg)

| Color | Hex | Role |
|---|---|---|
| Creative Violet | #A78BFA | Brand, creativity, intelligence |
| Harmonic Teal | #5EEAD4 | Music, flow, discovery |
| Signal Indigo | #818CF8 | Analysis, structure, technology |
| Expression Rose | #E879B9 | Artistic expression, variation |
| Analog Amber | #F5B971 | Ideas, warmth, experimentation |
| Studio Graphite | #101016 | Focus, workspace, foundation |

![Gradient](images/gradient.svg)

Use the indigo–violet–rose gradient for marketing, onboarding, splash screens and select discovery moments, not ordinary controls. Calm workspaces let user content provide visual richness.

## 3. Primitive tokens

![Color scales](images/scales.svg)

50–950 scales, lightest to darkest. Full values are in the CSS reference below.

## 4. Product identity

![Product family](images/products.svg)

Organization: violet; Motif: teal; future Knowledge: indigo; future Notebook: rose. These are conceptual names and identities, not final logos. AI retains violet across products, distinct from the primary creative workflow.

## 5. Themes

Dark-first studio environment with a first-class light theme for daytime, reading and mobile.

![Dark](images/theme-dark.svg)
![Light](images/theme-light.svg)

## 6. Motif domain colors

![Tracks](images/tracks.svg)

Instrument assignments are configurable defaults. Drums amber, bass indigo, piano teal, guitar rose, vocals coral, synth violet, strings blue, other graphite.

![Harmony](images/harmony.svg)

Tonic teal (resolution); predominant indigo (preparation); dominant amber (tension); secondary dominant rose (temporary tonal direction); modal interchange violet (exploration); chromatic/other graphite (context dependent).

![Transport](images/transport.svg)

Use conventional green/amber/red signal metering and red recording. Transport play and loop use product accent. Keep signal thresholds grounded in the actual audio engine, not this illustrative meter.

## 7. AI and semantic relationships

![Graph](images/graph.svg)

Original musical idea teal; harmony indigo; variation rose; rhythm amber; AI suggestion violet; written note blue; generic relationship graphite. Connect musical motifs to chords, rhythm, written notes, emotional qualities and generated variations. Always include provenance labels or icons; color alone must not distinguish human and AI content.

## 8. Token architecture

![Architecture](images/architecture.svg)

Primitive → Semantic → Product → Component. Dependency direction is reversed: components consume product/semantic aliases, which consume primitives. Components should not know the product or theme. CSS custom properties work across React, Angular and Lit, including inherited Shadow DOM properties.

## 9. Typography

![Typography](images/typography.svg)

Space Grotesk for display, Inter for UI, JetBrains Mono for technical/musical data. Use tabular numerals for BPM, timecodes, frequency, dB and measures. Font specimens are illustrative and may render with fallback fonts.

| Role | Size | Line height |
|---|---:|---:|
| Display | 48px | 1.10 |
| H1 | 36px | 1.20 |
| H2 | 28px | 1.25 |
| H3 | 22px | 1.30 |
| H4 | 18px | 1.40 |
| Body large | 16px | 1.50 |
| Body | 14px | 1.50 |
| Body small | 13px | 1.50 |
| Caption | 12px | 1.40 |
| Micro | 11px | 1.40 |

## 10. Spacing, radius, elevation and motion

![Spacing](images/spacing.svg)

4px base grid with 2px increments for dense controls. Spacing: 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96px. Radius: 2, 4, 8, 12, 16, 24px and full. Compact/default/comfortable/touch controls: 28/36/44/48px. Restrained radii and minimal shadows. Mobile needs larger targets.

Motion: instant 0ms; fast 100ms (hover/transport); normal 180ms (buttons); moderate 240ms (menus); slow 360ms (panels); expressive 600ms (onboarding). Avoid decorative animation during recording and playback. Respect reduced motion.

## 11. Implementation

Spectrum is implemented as W3C DTCG token files built with Style Dictionary v5 ([ADR-012](../../docs/adr/012-spectrum-design-tokens.md)). The generated reference (swatches, type, spacing, motion, components, both themes) is served by the `site` app at `/design/`.

### Use it in an app

```tsx
// main.tsx
import '@cer10ai/spectrum/fonts.css'
import '@cer10ai/spectrum/styles.css' // tokens + base + components
import '@cer10ai/spectrum/products/motif.css' // only apps that use the Motif product tokens
import '@cer10ai/motif-ui/styles.css' // only apps that use Motif components

// components
import { Button, Dialog, Icon, Panel, TextField, ThemeToggle } from '@cer10ai/spectrum'
import { PianoRoll, Transport, Waveform, AudioMeter } from '@cer10ai/motif-ui'
```

```ts
// vite.config.ts: theme script (no flash), theme-color metas, favicons; `pwa: true` adds app icons
import { manifestIcons, spectrum, themeColors } from '@cer10ai/spectrum/vite'
export default defineConfig({ plugins: [react(), spectrum({ pwa: true })] })
```

```js
// stylelint.config.mjs: no literal colors, no unknown --c10-*/--motif-* variables
export { default } from '@cer10ai/spectrum/stylelint'
```

Scope with attributes on `<html>` (or any element): `data-product="motif"` for the product accent and Motif tokens, `data-theme="light|dark"` (unset follows the system), `data-density="compact|comfortable|touch"`. Put the product and theme attributes on the same element, or the product inside the theme.

### Layout

```text
tokens/                         DTCG source (the only place values are edited)
  core/                         primitives: color scales, typography, dimension, motion, z-index, brand
  semantic/                     layout, dark, light, density-*, motion-reduced
  products/motif/               layout, dark, light (accent override + Motif domain tokens)
build/                          Style Dictionary config, transforms, formats, Vite plugin
src/                            React components (icons/, inputs/), theme runtime (theme/), authored CSS (styles/), fonts.css
figma/                          Tokens Studio sets and themes, generated and committed (one-way sync to Figma)
brand/                          brand kit assets: logos, icons, favicons, avatars, marketing, exports
lint/                           shared Stylelint config and the unknown-token rule
dist/                           generated: css/, json/, ts/ (git-ignored)
```

### Token source

- Files use `$type`, `$value`, `$description` and `$extensions["ai.cer10"]` (`css: false` keeps a token out of the CSS, `angle` for gradients). Colors are DTCG 2025.10 objects (`colorSpace`, `components`, `hex`); dimensions and durations are `{ value, unit }`.
- Reference other tokens (`{color.teal.300}`) rather than repeating values. `accent.$root` is the token for the group itself (`--c10-accent`).
- `dark` and `light` define the same paths; a product's `light` file only overrides what its `dark` file defines.

### Names, selectors and layers

| Source path | CSS custom property |
|---|---|
| `color.teal.300` | `--c10-color-teal-300` |
| `bg.canvas`, `text.primary`, `accent` | `--c10-bg-canvas`, `--c10-text-primary`, `--c10-accent` |
| `motif.track.drums` (product token) | `--motif-track-drums` |

| Rule set | Selector |
|---|---|
| Core | `:root` |
| Dark (default) | `:root, [data-theme="dark"]` |
| Light | `[data-theme="light"]`; `@media (prefers-color-scheme: light)` for `:root:not([data-theme])` |
| Aliases (focus, control height, panel) | `:root, [data-theme], [data-product]` (aliases resolve where declared, so they are redeclared on scoped elements) |
| Density | `[data-density="compact" \| "comfortable" \| "touch"]` |
| Reduced motion | `@media (prefers-reduced-motion: reduce)` |
| Product | `[data-product="motif"]`, with light variants scoped by `[data-theme="light"]` or the system query |

Layer order is `c10.reset, c10.tokens, c10.base, c10.components`, so unlayered application CSS always wins.

### Outputs and entry points

| Import | Contents |
|---|---|
| `@cer10ai/spectrum/styles.css` | tokens, base and component CSS |
| `@cer10ai/spectrum/tokens.css` | tokens only |
| `@cer10ai/spectrum/products/motif.css` | Motif product tokens (`--motif-*`, teal accent) |
| `@cer10ai/spectrum/fonts.css` | self-hosted Latin variable fonts (Inter, Space Grotesk, JetBrains Mono) |
| `@cer10ai/spectrum` | `Button`, `Panel`, `Card`, `HeroBanner`, `Icon`, `TextField`, `TextArea`, `Select`, `Checkbox`, `Switch`, `Slider`, `Dialog`, `Logo`, `ProvenanceBadge`, `ThemeToggle`, theme helpers, `cssVar()` |
| `@cer10ai/motif-ui` | Motif components `Transport`, `Waveform`, `AudioMeter`, `PianoRoll` (own package, `packages/motif-ui`) |
| `dist/swift/*.swift`, `dist/kotlin/*.kt` | SwiftUI and Compose objects: `SpectrumDark`, `SpectrumLight`, `MotifDark`, `MotifLight` (colors, dimensions, durations, numbers, weights, families) |
| `figma/*.json` | Tokens Studio sets, `$themes.json`, `$metadata.json` |
| `@cer10ai/spectrum/tokens/<dark\|light\|motif-dark\|motif-light>.json` | resolved tokens (type, value, reference, CSS variable) |
| `@cer10ai/spectrum/tokens/source/*` | the DTCG source, for design-tool import |
| `@cer10ai/spectrum/brand/*` | brand kit assets |

`cssVar('bg.canvas')` returns `var(--c10-bg-canvas)` and is checked at compile time; use it when a value must be set from TypeScript (for example SVG or canvas drawing).

### Commands

Run from the repo root (Nx builds tokens first where needed):

- `pnpm --filter @cer10ai/spectrum build` regenerates `dist/`; `... dev` rebuilds on token or style changes
- `pnpm exec nx run spectrum:test` structure, parity, WCAG contrast, component and plugin tests
- `pnpm exec nx run spectrum:lint` ESLint and Stylelint; `pnpm exec nx run spectrum:typecheck`

### Quality gates

- Broken and circular references fail the build.
- Tests check that every token has a type, `dark`/`light` parity, product overlay rules, built CSS shape, and WCAG 2.2 AA contrast for text, status, focus, border and brand-mark pairs in the dark, light, Motif dark and Motif light themes. Add new themed pairs to `src/tokens.test.ts`.
- Stylelint rejects literal colors and unknown `--c10-*`/`--motif-*` variables in the package and in apps.

### Icons, inputs and dialogs

- `HeroBanner` displays supplied artwork with an accessible, visually hidden `title` (the page's `h1`) and `description`; pass the artwork URL and intrinsic `imageWidth`/`imageHeight`. `Card` groups content under an `h2`, with an optional Spectrum `icon`. The site uses these for its brand hero and Products, Services and Design cards.

- `Icon` draws from our own outlined set (24px grid, 2px round stroke; `iconPaths` lists them). Icons are decorative unless you pass `label`. Add an icon in `src/icons/paths.ts`.
- `TextField`, `TextArea`, `Select`, `Checkbox`, `Switch` and `Slider` wrap native controls with a label, optional hint and error. Errors set `aria-invalid` and show text with an icon, never color alone. `Select` stays a native `<select>` for phones.
- `Dialog` is a native modal `<dialog>`: focus trap, Escape, inert background and focus return come from the platform; backdrop click and the close button also close it.

### Other platforms: native and Figma

- **Swift and Kotlin:** `build` writes SwiftUI `Color`/`CGFloat` and Compose `Color`/`dp`/`sp` objects per theme and product theme. Rem is converted at 16px, durations are seconds (Swift) or milliseconds (Compose). Shadows, gradients and easing are web-only. Tests check the output everywhere and type-check the Swift with `swiftc` on macOS, where the SwiftUI framework is available.
- **Figma (Tokens Studio):** `build` writes `figma/` (sets `core`, `layout`, `theme-dark`, `theme-light`, density, product sets; `$themes.json` with Dark, Light, Motif Dark and Motif Light). Commit the folder (CI fails when it is stale). In Tokens Studio use *Sync providers → GitHub*, repository `cer10ai/studio`, branch `develop`, folder `packages/spectrum/figma`, and **pull only**: changes made in Figma go back into `tokens/` through a PR, then rebuild. Figma's Variables write API needs an Enterprise plan and is not used.

### Theme runtime

`useTheme()` and `ThemeToggle` manage `system | light | dark`, stored in `localStorage` (`c10-theme`). `system` removes `data-theme`. The Vite plugin injects a hashed, external blocking script (`src/theme/init.js`) so the stored theme applies before first paint without inline scripts (the CSP is `default-src 'self'`); a test keeps it in step with `applyTheme()`.

### Add or change tokens

1. Edit the DTCG file (a new primitive in `core/`, a themed value in both `semantic/dark` and `semantic/light`).
2. `pnpm --filter @cer10ai/spectrum build`, then `nx run spectrum:test` and check `/design/` in both themes.
3. A new product: add `tokens/products/<name>/{layout,dark,light}.tokens.json`, add the name to `products` in `build/config.mjs`, and a `src/styles/<name>.css` for its components. Ask first (new product palette).
4. Renaming a token renames its CSS variable for every app; update consumers in the same change.

### Not yet implemented

Menus, tabs, tooltips and toasts; Storybook or visual regression; a compiled check of the Kotlin output; Figma-to-code round trips. The wordmark is outlined Space Grotesk Medium (see `brand/README.md`); the tagline stays Inter.


## 12. Design system playground requirements

Preview each product in dark/light and compact/default/touch density. Show primary, secondary, ghost, AI and destructive actions, input, checkbox, toggle, AI assistant and success/warning/error states. Product accents: cer10.ai #A78BFA/#6D28D9; Motif #5EEAD4/#0F766E; Knowledge #818CF8/#4338CA; Notebook #E879B9/#9D1D62. Theme illustrations above are static references, not working controls. Future product overrides remain to be implemented.

## 13. Motif application concept

![Workspace](images/workspace.svg)

Hybrid DAW, AI assistant and connected notebook. Library, Studio, Explore, Notebook, Connections; project navigation, multitrack timeline, transport, harmonic structure, AI insights and DAW connection status. AI should be integrated into the workflow rather than dominate it. Motif should feel like a musical instrument with intelligence built in. All displayed audio and connection states are illustrative.

## 14. Accessibility

Target WCAG 2.2 AA. Normal text 4.5:1, large text 3:1, non-text UI 3:1 where required. AAA normal text 7:1 and large text 4.5:1. Calculate contrast using relative sRGB luminance, (Llighter + 0.05)/(Ldarker + 0.05). Audit actual adjacent colors and all states, not just palette pairs. Keyboard-accessible piano rolls and timelines, visible focus, accessible graph alternatives, configurable track colors, reduced motion, appropriate touch targets and visual fatigue considerations.

## 15. Platform strategy

![Pipeline](images/pipeline.svg)

The DTCG source is platform-independent. CSS for web and desktop (Tauri), SwiftUI, Compose and Tokens Studio files are generated and tested today (see section 11).


## 16. Final specification

Spectrum v0.1; creative by nature, intelligent by design. Motif: Ideas into music. Violet organization, teal Motif, violet AI, dark-first with light theme, Lucide-style outlined icons, modern minimal technical expressive aesthetic, `--c10-` shared prefix and `--motif-` domain prefix. Keep product identity, AI identity and creative content distinct.

## 17. Status and open decisions

Implemented: tokens, themes, product scoping, density, components, icon set, theme runtime, Vite plugin, Stylelint config, native and Figma outputs and tests (section 11). Spectrum name, palette, fonts, musical associations, dark-first default and future product identities remain proposals; validate accessibility with real devices and perceptual scales and musician usability. The SVGs in `images/` are simplified static redraws, not generated from the tokens.
