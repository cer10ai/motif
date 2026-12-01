// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..')

type ResolvedToken = { type: string; value: string; reference: string | null; cssVar: string | null }
type Resolved = Record<string, ResolvedToken>

const resolved = (view: string): Resolved =>
  JSON.parse(readFileSync(join(ROOT, `dist/json/tokens.${view}.json`), 'utf8'))

const source = (file: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(ROOT, 'tokens', file), 'utf8'))

/** Dotted paths of every token (node with `$value`) in a DTCG file. */
function paths(node: Record<string, unknown>, prefix: string[] = []): string[] {
  return Object.entries(node).flatMap(([key, child]) => {
    if (key.startsWith('$') && key !== '$root') return []
    const next = key === '$root' ? prefix : [...prefix, key]
    if (child && typeof child === 'object' && '$value' in child) return [next.join('.')]
    return child && typeof child === 'object' ? paths(child as Record<string, unknown>, next) : []
  })
}

const files = (dir: string) =>
  readdirSync(join(ROOT, 'tokens', dir)).filter((f) => f.endsWith('.tokens.json')).map((f) => `${dir}/${f}`)

describe('token sources', () => {
  it('declares every token with a DTCG $type and $value', () => {
    const missing: string[] = []
    const walk = (node: Record<string, unknown>, path: string[], inherited?: string) => {
      const type = (node.$type as string | undefined) ?? inherited
      for (const [key, child] of Object.entries(node)) {
        if (!child || typeof child !== 'object' || (key.startsWith('$') && key !== '$root')) continue
        const childNode = child as Record<string, unknown>
        if ('$value' in childNode) {
          if (!((childNode.$type as string | undefined) ?? type)) missing.push([...path, key].join('.'))
        } else {
          walk(childNode, [...path, key], type)
        }
      }
    }
    for (const file of [...files('core'), ...files('semantic'), ...files('products/motif')]) {
      walk(source(file), [file])
    }
    expect(missing).toEqual([])
  })

  it('keeps the dark and light themes in lockstep', () => {
    expect(paths(source('semantic/light.tokens.json')).sort()).toEqual(
      paths(source('semantic/dark.tokens.json')).sort(),
    )
  })

  it('lets a product theme only override tokens its dark theme defines, accent included', () => {
    const dark = new Set(paths(source('products/motif/dark.tokens.json')))
    const light = paths(source('products/motif/light.tokens.json'))
    expect(light.filter((path) => !dark.has(path))).toEqual([])
    const accentDark = [...dark].filter((path) => path.startsWith('accent')).sort()
    expect(light.filter((path) => path.startsWith('accent')).sort()).toEqual(accentDark)
  })

  it('defines each org-level token once across core, semantic and density files', () => {
    const seen = new Map<string, string>()
    const duplicates: string[] = []
    const shared = [
      ...files('core'),
      'semantic/layout.tokens.json',
      'semantic/dark.tokens.json',
      'semantic/motion-reduced.tokens.json',
      ...files('semantic').filter((f) => f.includes('density')),
    ]
    for (const file of shared) {
      for (const path of paths(source(file))) {
        // Density and reduced motion deliberately restate layout and motion tokens.
        const intentional = file.includes('density') || file.includes('motion-reduced')
        if (seen.has(path) && !intentional) duplicates.push(`${path} (${seen.get(path)}, ${file})`)
        seen.set(path, file)
      }
    }
    expect(duplicates).toEqual([])
  })
})

describe('built output', () => {
  it('emits typed var() references for every CSS token', () => {
    const names: string[] = JSON.parse(readFileSync(join(ROOT, 'dist/json/css-vars.json'), 'utf8'))
    expect(names).toContain('--c10-accent')
    expect(names).toContain('--motif-track-drums')
    expect(names.every((name) => /^--(c10|motif)-/.test(name))).toBe(true)
    expect(names.some((name) => name.includes('brand-mono'))).toBe(false)
  })

  it('keeps token references as var() so themes stay overridable', () => {
    const css = readFileSync(join(ROOT, 'dist/css/tokens.css'), 'utf8')
    expect(css).toContain('--c10-accent: var(--c10-brand-primary);')
    expect(css).toContain('@layer c10.tokens')
    expect(css).toContain('@media (prefers-color-scheme: light)')
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
  })

  it('scopes product tokens to the data-product attribute', () => {
    const css = readFileSync(join(ROOT, 'dist/css/products/motif.css'), 'utf8')
    expect(css).toContain('[data-product="motif"] {')
    expect(css).toContain(':root:not([data-theme])[data-product="motif"]')
  })
})

/** WCAG 2.x relative luminance contrast ratio of two #rrggbb colors. */
function contrast(foreground: string, background: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const channel = parseInt(hex.slice(i, i + 2), 16) / 255
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

type Pair = [foreground: string, background: string, minimum: number]

const TEXT = 4.5 // WCAG 1.4.3, normal text
const UI = 3 // WCAG 1.4.11, UI components and graphics

const orgPairs: Pair[] = [
  ...['text.primary', 'text.secondary', 'text.muted'].flatMap((fg) =>
    ['bg.canvas', 'bg.surface', 'bg.elevated'].map((bg): Pair => [fg, bg, TEXT]),
  ),
  ['text.link', 'bg.canvas', TEXT],
  ['text.link', 'bg.surface', TEXT],
  ['accent.contrast', 'accent', TEXT],
  ['accent.contrast', 'accent.hover', TEXT],
  ['accent.contrast', 'accent.active', TEXT],
  ['ai.text', 'ai.bg', TEXT],
  ['success.text', 'success.bg', TEXT],
  ['warning.text', 'warning.bg', TEXT],
  ['error.text', 'error.bg', TEXT],
  ['info.text', 'info.bg', TEXT],
  ['border.interactive', 'bg.surface', UI],
  ['border.interactive', 'bg.canvas', UI],
  ['focus.ring', 'bg.canvas', UI],
  ['focus.ring', 'bg.surface', UI],
  ['brand.mark.aperture', 'brand.mark.background', UI],
  ['brand.mark.wave', 'brand.mark.background', UI],
]

const motifPairs: Pair[] = [
  ...orgPairs.filter(([fg]) => fg.startsWith('accent') || fg === 'text.link' || fg === 'focus.ring'),
  ...Object.keys(resolved('motif-dark'))
    .filter((path) => /^motif\.(harmony|node|track)\./.test(path) && !path.includes('.height'))
    .map((path): Pair => [path, 'bg.canvas', UI]),
  ...['low', 'high', 'clip'].map((zone): Pair => [`motif.meter.${zone}`, 'motif.meter.inactive', UI]),
  ['motif.waveform', 'motif.timeline.bg', UI],
  ['motif.playhead', 'motif.timeline.bg', UI],
]

describe.each([
  ['dark', 'dark', orgPairs],
  ['light', 'light', orgPairs],
  ['motif dark', 'motif-dark', motifPairs],
  ['motif light', 'motif-light', motifPairs],
])('WCAG contrast, %s theme', (_name, view, pairs) => {
  const tokens = resolved(view)
  it.each(pairs.map(([fg, bg, min]) => [fg, bg, min] as const))('%s on %s is at least %s:1', (fg, bg, min) => {
    expect(tokens[fg], fg).toBeDefined()
    expect(tokens[bg], bg).toBeDefined()
    expect(contrast(tokens[fg].value, tokens[bg].value)).toBeGreaterThanOrEqual(min)
  })
})

describe('native outputs', () => {
  const read = (file: string) => readFileSync(join(ROOT, 'dist', file), 'utf8')
  const canTypecheckSwift =
    process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0

  it('emits Swift and Kotlin for every theme and product theme', () => {
    for (const name of ['SpectrumDark', 'SpectrumLight', 'MotifDark', 'MotifLight']) {
      expect(read(`swift/${name}.swift`)).toContain(`public enum ${name}`)
      expect(read(`kotlin/${name}.kt`)).toContain(`public object ${name}`)
    }
  })

  it('converts values to native units and themes the same names differently', () => {
    const dark = read('swift/SpectrumDark.swift')
    const light = read('swift/SpectrumLight.swift')
    expect(dark).toContain('public static let radiusMd = CGFloat(8)')
    expect(dark).toContain('public static let durationFast = 0.1')
    expect(dark).toContain('public static let fontBody = "Inter Variable"')
    expect(dark).toContain('public static let bgCanvas = Color(')
    expect(dark.match(/bgCanvas = .*/)?.[0]).not.toBe(light.match(/bgCanvas = .*/)?.[0])
    const kotlin = read('kotlin/SpectrumDark.kt')
    expect(kotlin).toContain('public val fontSizeMd = 14.sp')
    expect(kotlin).toContain('public val space4 = 16.dp')
    expect(kotlin).toContain('public val durationFast = 100')
    expect(kotlin).toContain('public val accentActive = Color(0xff8e60f6)')
  })

  it('leaves web-only types (shadow, gradient, easing) out', () => {
    expect(read('swift/SpectrumDark.swift')).not.toMatch(/shadow|gradient|easeStandard/i)
  })

  it.skipIf(!canTypecheckSwift)('compiles as Swift', () => {
    const files = ['SpectrumDark', 'SpectrumLight', 'MotifDark', 'MotifLight'].map((n) => join(ROOT, `dist/swift/${n}.swift`))
    const result = spawnSync('swiftc', ['-typecheck', ...files], { encoding: 'utf8' })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  }, 60_000)
})

describe('Tokens Studio export', () => {
  const figma = (file: string) => JSON.parse(readFileSync(join(ROOT, 'figma', file), 'utf8'))

  it('keeps references and maps $root to DEFAULT', () => {
    const dark = figma('theme-dark.json')
    expect(dark.accent.DEFAULT).toEqual({ value: '{brand.primary}', type: 'color' })
    expect(figma('layout.json').text.link.value).toBe('{accent.DEFAULT}')
  })

  it('maps token types and values', () => {
    const core = figma('core.json')
    expect(core.space['4']).toEqual({ value: '1rem', type: 'spacing' })
    expect(core.font.body.type).toBe('fontFamilies')
    expect(core['letter-spacing'].tight.value).toBe('-2.5%')
    expect(figma('theme-dark.json').shadow.sm.value).toMatchObject({ y: '1px', blur: '3px', type: 'dropShadow' })
  })

  it('lists every set once and enables the right ones per theme', () => {
    const order: string[] = figma('$metadata.json').tokenSetOrder
    expect(new Set(order).size).toBe(order.length)
    for (const set of order) expect(() => figma(`${set}.json`)).not.toThrow()
    const themes = figma('$themes.json') as { name: string; selectedTokenSets: Record<string, string> }[]
    const motifLight = themes.find((theme) => theme.name === 'Motif Light')!
    expect(motifLight.selectedTokenSets).toMatchObject({ core: 'source', 'theme-light': 'enabled', 'theme-dark': 'disabled', 'product-motif-light': 'enabled' })
  })
})
