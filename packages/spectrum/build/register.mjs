import StyleDictionary from 'style-dictionary'
import { formattedVariables } from 'style-dictionary/utils'
import { EXT, LAYER, cssVarName } from './config.mjs'

const hasCss = (token) => token.$extensions?.[EXT]?.css !== false

const dotted = (path) => path.filter((segment) => segment !== '$root').join('.')
const cssName = cssVarName

/** `{color.indigo.400}` -> `var(--c10-color-indigo-400)` */
const referenceToVar = (reference) => `var(${cssName(reference.slice(1, -1).split('.'))})`

const isReference = (value) => typeof value === 'string' && /^\{[^}]+\}$/.test(value)

/**
 * `css` transform group, with `ms` durations kept as written (the stock `time/seconds`
 * transform would turn `100ms` into `0.1s`) and the transforms for the token shapes the
 * stock group does not cover.
 */
export function registerTransforms() {
  StyleDictionary.registerTransform({
    name: 'c10/name/css',
    type: 'name',
    // `formattedVariables` adds the leading `--`.
    transform: (token) => cssVarName(token.path).slice(2),
  })

  StyleDictionary.registerTransform({
    name: 'c10/duration/css',
    type: 'value',
    transitive: true,
    filter: (token) => token.$type === 'duration',
    transform: (token) =>
      typeof token.$value === 'object' ? `${token.$value.value}${token.$value.unit}` : token.$value,
  })

  // DTCG dimensions are px/rem only; tracking is an em-based ratio, so it is a plain number.
  StyleDictionary.registerTransform({
    name: 'c10/letter-spacing/css',
    type: 'value',
    filter: (token) => token.path[0] === 'letter-spacing',
    transform: (token) => `${token.$value}em`,
  })

  // Emits `var()` references so gradients follow the active theme.
  StyleDictionary.registerTransform({
    name: 'c10/gradient/css',
    type: 'value',
    transitive: true,
    filter: (token) => token.$type === 'gradient',
    transform: (token) => {
      const angle = token.$extensions?.[EXT]?.angle ?? '180deg'
      const stops = token.original.$value.map(({ color, position }) => {
        const resolved = isReference(color) ? referenceToVar(color) : color.hex
        return `${resolved} ${Math.round(position * 100)}%`
      })
      return `linear-gradient(${angle}, ${stops.join(', ')})`
    },
  })

  StyleDictionary.registerTransformGroup({
    name: 'c10/css',
    transforms: [
      'attribute/cti',
      'c10/name/css',
      'c10/duration/css',
      'c10/letter-spacing/css',
      'c10/gradient/css',
      'size/rem',
      'color/css',
      'fontFamily/css',
      'cubicBezier/css',
      'shadow/css/shorthand',
    ],
  })
}

const PX_PER_REM = 16
const NATIVE_TYPES = new Set(['color', 'dimension', 'duration', 'number', 'fontWeight', 'fontFamily'])
const toPx = ({ value, unit }) => (unit === 'rem' ? value * PX_PER_REM : value)
const isFontSize = (token) => token.path[0] === 'font-size'

/**
 * Swift (SwiftUI) and Kotlin (Compose) transforms. Only the token types that have a direct native
 * equivalent are emitted: colors, dimensions (rem at 16px), durations, numbers, weights, families.
 * Shadows, gradients and easing curves stay web-only until a consumer needs them.
 */
export function registerNativeTransforms() {
  const dimension = (name, format) =>
    StyleDictionary.registerTransform({
      name,
      type: 'value',
      filter: (token) => token.$type === 'dimension',
      transform: (token) => format(toPx(token.$value), token),
    })
  dimension('c10/native/dimension/swift', (px) => `CGFloat(${px})`)
  dimension('c10/native/dimension/compose', (px, token) => `${px}.${isFontSize(token) ? 'sp' : 'dp'}`)

  // Swift durations are seconds (TimeInterval); Compose animation specs take milliseconds.
  StyleDictionary.registerTransform({
    name: 'c10/native/duration/swift',
    type: 'value',
    filter: (token) => token.$type === 'duration',
    transform: (token) => token.$value.value / 1000,
  })
  StyleDictionary.registerTransform({
    name: 'c10/native/duration/compose',
    type: 'value',
    filter: (token) => token.$type === 'duration',
    transform: (token) => token.$value.value,
  })
  StyleDictionary.registerTransform({
    name: 'c10/native/fontFamily',
    type: 'value',
    transitive: true,
    filter: (token) => token.$type === 'fontFamily',
    transform: (token) => JSON.stringify([token.$value].flat()[0]),
  })

  StyleDictionary.registerTransformGroup({
    name: 'c10/swift',
    transforms: ['attribute/cti', 'name/camel', 'c10/native/dimension/swift', 'c10/native/duration/swift', 'c10/native/fontFamily', 'color/ColorSwiftUI'],
  })
  StyleDictionary.registerTransformGroup({
    name: 'c10/compose',
    transforms: ['attribute/cti', 'name/camel', 'c10/native/dimension/compose', 'c10/native/duration/compose', 'c10/native/fontFamily', 'color/composeColor'],
  })
  StyleDictionary.registerFilter({ name: 'c10/native-token', filter: (token) => NATIVE_TYPES.has(token.$type) })
}

export function registerFilters() {
  StyleDictionary.registerFilter({
    name: 'c10/css-source',
    filter: (token) => token.isSource && hasCss(token),
  })
  StyleDictionary.registerFilter({ name: 'c10/css-token', filter: hasCss })
}

const indent = (text, pad) => text.replace(/^(?=.)/gm, pad)

export function registerFormats() {
  // CSS custom properties for one rule set, nested in `@layer` and the set's rules.
  StyleDictionary.registerFormat({
    name: 'c10/css/rules',
    format: ({ dictionary, options }) => {
      const { rules, colorScheme } = options
      const variables = formattedVariables({
        format: 'css',
        dictionary,
        outputReferences: true,
        usesDtcg: true,
        formatting: { indentation: '  ' },
      })
      const declarations = colorScheme ? `  color-scheme: ${colorScheme};\n${variables}` : variables
      const blocks = rules.map(({ selectors, media }) => {
        const rule = `${selectors.join(',\n')} {\n${declarations}\n}`
        return media ? `@media ${media} {\n${indent(rule, '  ')}\n}` : rule
      })
      return `/* Generated by @cer10ai/spectrum; do not edit. */\n@layer ${LAYER} {\n${indent(blocks.join('\n'), '  ')}\n}\n`
    },
  })

  // Flat `dotted.path -> metadata` map of resolved values for docs, tests and tooling.
  StyleDictionary.registerFormat({
    name: 'c10/json/resolved',
    format: ({ dictionary }) => {
      const tokens = {}
      for (const token of dictionary.allTokens) {
        const original = token.original.$value
        tokens[dotted(token.path)] = {
          type: token.$type,
          value: token.$value,
          reference: isReference(original) ? original.slice(1, -1) : null,
          cssVar: hasCss(token) ? cssName(token.path) : null,
          description: token.$description ?? null,
        }
      }
      return `${JSON.stringify(tokens, null, 2)}\n`
    },
  })

  // Typed `var()` references so TypeScript never hand-writes custom property names.
  StyleDictionary.registerFormat({
    name: 'c10/ts/css-vars',
    format: ({ dictionary }) => {
      const entries = dictionary.allTokens
        .filter(hasCss)
        .map((token) => `  '${dotted(token.path)}': 'var(${cssName(token.path)})',`)
      return [
        '// Generated by @cer10ai/spectrum; do not edit.',
        'export const cssVars = {',
        ...entries,
        '} as const',
        '',
        'export type TokenPath = keyof typeof cssVars',
        '',
        '/** The `var(--c10-*)` reference for a token path, checked at compile time. */',
        'export function cssVar(path: TokenPath): string {',
        '  return cssVars[path]',
        '}',
        '',
      ].join('\n')
    },
  })
}

const hex2 = (n) => Math.round(n * 255).toString(16).padStart(2, '0')

/** DTCG color object -> `#rrggbb`, or `rgba()` when it has alpha. */
function colorToString(color) {
  if (typeof color === 'string') return color
  const [r, g, b] = color.components
  if (color.alpha !== undefined && color.alpha !== 1) {
    return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${color.alpha})`
  }
  return color.hex ?? `#${hex2(r)}${hex2(g)}${hex2(b)}`
}

const dimensionToString = (dimension) =>
  typeof dimension === 'string' ? dimension : `${dimension.value}${dimension.unit}`

// Tokens Studio has no `$root`; `DEFAULT` is its convention for a group's own value.
const studioRef = (value) => (isReference(value) ? value.replaceAll('.$root', '.DEFAULT') : value)

function studioType(token) {
  const [group] = token.path
  switch (token.$type) {
    case 'color':
    case 'gradient':
      return 'color'
    case 'fontFamily':
      return 'fontFamilies'
    case 'fontWeight':
      return 'fontWeights'
    case 'shadow':
      return 'boxShadow'
    case 'dimension':
      if (token.path.at(-1) === 'radius') return 'borderRadius'
      if (token.path.at(-1) === 'padding') return 'spacing'
      return { 'font-size': 'fontSizes', space: 'spacing', radius: 'borderRadius' }[group] ?? 'sizing'
    case 'number':
      return { 'line-height': 'lineHeights', 'letter-spacing': 'letterSpacing' }[group] ?? 'other'
    default:
      return 'other'
  }
}

/** Raw (reference-preserving) DTCG value -> Tokens Studio value. */
function studioValue(token) {
  const value = token.original.$value
  if (isReference(value)) return studioRef(value)
  switch (token.$type) {
    case 'color':
      return colorToString(value)
    case 'dimension':
      return dimensionToString(value)
    case 'duration':
      return dimensionToString(value)
    case 'cubicBezier':
      return `cubic-bezier(${value.join(', ')})`
    case 'fontFamily':
      return [value].flat()[0]
    case 'number':
      return token.path[0] === 'letter-spacing' ? `${value * 100}%` : value
    case 'shadow':
      return {
        x: dimensionToString(value.offsetX),
        y: dimensionToString(value.offsetY),
        blur: dimensionToString(value.blur),
        spread: dimensionToString(value.spread),
        color: isReference(value.color) ? studioRef(value.color) : colorToString(value.color),
        type: 'dropShadow',
      }
    case 'gradient': {
      const stops = value.map(({ color, position }) => `${isReference(color) ? studioRef(color) : colorToString(color)} ${Math.round(position * 100)}%`)
      return `linear-gradient(${token.$extensions?.[EXT]?.angle ?? '180deg'}, ${stops.join(', ')})`
    }
    default:
      return value
  }
}

export function registerFigmaFormat() {
  // One Tokens Studio token set (classic `value`/`type` keys) per rule set, references intact.
  StyleDictionary.registerFormat({
    name: 'c10/tokens-studio',
    format: ({ dictionary }) => {
      const root = {}
      for (const token of dictionary.allTokens) {
        const path = token.path.map((segment) => (segment === '$root' ? 'DEFAULT' : segment))
        const leaf = path.slice(0, -1).reduce((node, segment) => (node[segment] ??= {}), root)
        leaf[path.at(-1)] = {
          value: studioValue(token),
          type: studioType(token),
          ...(token.$description && { description: token.$description }),
        }
      }
      return `${JSON.stringify(root, null, 2)}\n`
    },
  })
}

export function registerAll() {
  registerFigmaFormat()
  registerTransforms()
  registerNativeTransforms()
  registerFilters()
  registerFormats()
}
