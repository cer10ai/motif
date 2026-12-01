import { fileURLToPath } from 'node:url'

export const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const DIST = `${ROOT}dist`

/** Org-level custom properties are `--c10-*`; a product's own tokens (`motif.*`) are `--motif-*`. */
export const PREFIX = 'c10'

/** Namespace for token metadata in `$extensions` (reverse-domain, per the DTCG spec). */
export const EXT = 'ai.cer10'

export const LAYER = 'c10.tokens'
export const LIGHT_MEDIA = '(prefers-color-scheme: light)'
export const REDUCED_MOTION_MEDIA = '(prefers-reduced-motion: reduce)'

const core = ['tokens/core/*.tokens.json']
const layout = 'tokens/semantic/layout.tokens.json'
const dark = 'tokens/semantic/dark.tokens.json'
const light = 'tokens/semantic/light.tokens.json'

const SYSTEM_LIGHT = ':root:not([data-theme])'

/**
 * One Style Dictionary build per CSS rule set. Modes (themes, densities, products) are separate
 * sets because they define the same token paths with different values; `include` supplies tokens
 * that are only needed to resolve references and is never emitted.
 *
 * `rules` are emitted in order, so later rules win ties on specificity.
 */
export const cssSets = [
  { id: 'core', source: core, include: [], rules: [{ selectors: [':root'] }] },
  {
    id: 'layout',
    source: [layout],
    include: [...core, dark],
    rules: [{ selectors: [':root', '[data-theme]', '[data-product]'] }],
  },
  {
    id: 'theme-dark',
    source: [dark],
    include: core,
    colorScheme: 'dark',
    rules: [{ selectors: [':root', '[data-theme="dark"]'] }],
  },
  {
    id: 'theme-light',
    source: [light],
    include: core,
    colorScheme: 'light',
    rules: [
      { selectors: ['[data-theme="light"]'] },
      { media: LIGHT_MEDIA, selectors: [SYSTEM_LIGHT] },
    ],
  },
  ...['compact', 'comfortable', 'touch'].map((density) => ({
    id: `density-${density}`,
    source: [`tokens/semantic/density-${density}.tokens.json`],
    include: [...core, layout, dark],
    rules: [{ selectors: [`[data-density="${density}"]`] }],
  })),
  {
    id: 'motion-reduced',
    source: ['tokens/semantic/motion-reduced.tokens.json'],
    include: core,
    rules: [{ media: REDUCED_MOTION_MEDIA, selectors: [':root'] }],
  },
]

/** Authored CSS bundled after the generated tokens, in order. */
export const authoredStyles = { base: ['base'], components: ['components', 'icon', 'inputs', 'dialog'] }

export const products = ['motif']

/** CSS custom property name for a token path (`$root` is the group itself). */
export function cssVarName(path) {
  const segments = path.filter((segment) => segment !== '$root')
  return products.includes(segments[0]) ? `--${segments.join('-')}` : `--${PREFIX}-${segments.join('-')}`
}

export function productSets(product) {
  const dir = `tokens/products/${product}`
  const attr = `[data-product="${product}"]`
  return [
    {
      id: `product-${product}`,
      source: [`${dir}/layout.tokens.json`, `${dir}/dark.tokens.json`],
      include: [...core, layout, dark],
      rules: [{ selectors: [attr] }],
    },
    {
      id: `product-${product}-light`,
      source: [`${dir}/light.tokens.json`],
      include: [...core, layout, light],
      rules: [
        { selectors: [`[data-theme="light"]${attr}`, `[data-theme="light"] ${attr}`] },
        {
          media: LIGHT_MEDIA,
          selectors: [`${SYSTEM_LIGHT}${attr}`, `${SYSTEM_LIGHT} ${attr}`],
        },
      ],
    },
  ]
}

/**
 * Full, resolved token views for JSON, TypeScript and documentation output. `all` holds every
 * token name (org plus every product, dark values) and also drives the typed `cssVars` map.
 */
export function views() {
  const productDir = (product) => `tokens/products/${product}`
  const base = (mode) => [...core, layout, mode === 'light' ? light : dark]
  const productFiles = (product, mode) => [
    `${productDir(product)}/layout.tokens.json`,
    `${productDir(product)}/dark.tokens.json`,
    ...(mode === 'light' ? [`${productDir(product)}/light.tokens.json`] : []),
  ]
  return [
    { id: 'all', source: [...base('dark'), ...products.flatMap((p) => productFiles(p, 'dark'))], ts: true },
    { id: 'dark', source: base('dark'), native: 'SpectrumDark' },
    { id: 'light', source: base('light'), native: 'SpectrumLight' },
    ...products.flatMap((product) =>
      ['dark', 'light'].map((mode) => ({
        id: `${product}-${mode}`,
        source: [...base(mode), ...productFiles(product, mode)],
        native: `${product[0].toUpperCase()}${product.slice(1)}${mode === 'dark' ? 'Dark' : 'Light'}`,
      })),
    ),
  ]
}

/**
 * Tokens Studio themes: which token sets each Figma theme enables. `core` is the `source` set
 * (referenced, not applied); the rest are applied in `tokenSetOrder`.
 */
export const figmaThemes = [
  { name: 'Dark', sets: ['layout', 'theme-dark'] },
  { name: 'Light', sets: ['layout', 'theme-light'] },
  ...products.flatMap((product) => [
    { name: `${product[0].toUpperCase()}${product.slice(1)} Dark`, sets: ['layout', 'theme-dark', `product-${product}`] },
    { name: `${product[0].toUpperCase()}${product.slice(1)} Light`, sets: ['layout', 'theme-light', `product-${product}`, `product-${product}-light`] },
  ]),
]
