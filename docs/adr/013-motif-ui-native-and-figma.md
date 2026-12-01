# ADR-013: Motif UI package, native token outputs and Figma sync

**Status:** Accepted  
**Date:** 2026-11-30

## Context

[ADR-012](012-spectrum-design-tokens.md) put the Motif components in a `@cer10ai/spectrum/motif` subpath and deferred an icon set, form controls, dialogs, a piano roll, non-web token outputs and Figma sync. The Motif components have grown (a piano roll is domain code with its own math and keyboard model), a Tauri companion and possibly a native app are planned, and design work happens in Figma.

## Decision

- **`packages/motif-ui`** (`@cer10ai/motif-ui`, product-prefixed per the naming rules) holds Motif-specific components: `Transport`, `Waveform`, `AudioMeter` and `PianoRoll`, with its own `styles.css`. It depends on `@cer10ai/spectrum` for tokens and `Icon`, is consumed as source, and is released as its own component (`motif-ui`). `spectrum` keeps only product-agnostic components and the Motif *tokens* (`products/motif.css`).
- **Spectrum additions:** an own-drawn outlined icon set (`Icon`, 24px grid, 2px round stroke, ~40 icons; no third-party icon dependency), `TextField`, `TextArea`, `Select`, `Checkbox`, `Switch`, `Slider` (native controls, labelled, with hint and error that never rely on color alone) and `Dialog` (native `<dialog>`: focus trap, Escape, inert background).
- **`PianoRoll`** is SVG, keyboard-first: arrows move focus between notes; Enter selects a note for editing, then arrows change pitch and time, Shift transposes an octave or resizes, Delete removes; pointer drag moves a selected note. Notes are described to screen readers (pitch, bar, beat, length, AI origin). It is controlled: the app owns the notes.
- **Native outputs:** Style Dictionary emits SwiftUI (`dist/swift/*.swift`, `Color`, `CGFloat`) and Jetpack Compose (`dist/kotlin/*.kt`, `Color`, `dp`/`sp`) objects per theme and product theme (`SpectrumDark`, `SpectrumLight`, `MotifDark`, `MotifLight`). Only types with a direct native equivalent are emitted (colors, dimensions at 16px per rem, durations, numbers, weights, families); shadows, gradients and easing stay web-only. Swift output is type-checked in the tests when `swiftc` is available; Kotlin is checked structurally.
- **Figma sync:** Style Dictionary also writes Tokens Studio sets and `$themes.json`/`$metadata.json` to `packages/spectrum/figma/`. The files are generated and committed, and CI fails when they are stale. The sync is one-way (code to Figma) through Tokens Studio's GitHub sync pointed at that folder; Figma's own Variables write API needs an Enterprise plan and is not used.
- **Wordmark:** the brand wordmark is outlined from Space Grotesk Medium (the Inter placeholder is gone); the tagline stays Inter, the brand's body face. The generator script lives in `brand/scripts/`.
- The dark pressed accent now uses `violet.450`, which meets 4.5:1 with dark text.

## Alternatives

- **Keep Motif components in `spectrum`:** simpler, but couples the org design system's releases and dependencies to one product's domain components.
- **`lucide-react` for icons:** mature and broad, but a dependency whose style we would have to follow; a small curated set is enough and ships as plain paths.
- **Radix, Headless UI or `react-aria` for inputs and dialogs:** richer behavior (comboboxes, menus), but a heavy dependency for controls the platform already provides. Revisit when a component the platform lacks is needed.
- **Canvas for the piano roll:** faster with thousands of notes, but weaker accessibility. Clips here are short; revisit if profiling shows a need.
- **Figma Variables REST API as the sync target:** Enterprise-only; Tokens Studio works on any plan.

## Consequences and follow-up

- One more workspace unit to version, release and include in the `site` Docker build; `motif-web` adds it as a dependency when Motif screens use it.
- Token renames now ripple into Swift, Kotlin and Figma files; the committed `figma/` folder makes such renames visible in review.
- Not yet done: menus, tabs, tooltips and toasts; piano roll resize by pointer, velocity editing and multi-select; a compiled check of the Kotlin output; Figma-to-code round trips.
