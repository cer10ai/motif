// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { manifestIcons, spectrum, themeColors } from '../build/vite-plugin.mjs'

describe('spectrum vite plugin', () => {
  it('injects a blocking external theme script and per-scheme theme colors', () => {
    const plugin = spectrum()
    const handler = (plugin.transformIndexHtml as { handler: () => { tag: string; attrs: Record<string, string> }[] }).handler
    const tags = handler()

    const script = tags.find((tag) => tag.tag === 'script')
    expect(script?.attrs.src).toMatch(/^\/assets\/theme-init-[0-9a-f]{8}\.js$/)
    expect(script?.attrs).not.toHaveProperty('type')

    const colors = themeColors()
    const themeMetas = tags.filter((tag) => tag.attrs.name === 'theme-color')
    expect(themeMetas.map((tag) => [tag.attrs['data-c10-scheme'], tag.attrs.content])).toEqual([
      ['dark', colors.dark],
      ['light', colors.light],
    ])
  })

  it('declares an any and a maskable icon for the manifest', () => {
    expect(manifestIcons.map((icon) => icon.purpose)).toContain('maskable')
    expect(manifestIcons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'any')).toBe(true)
  })
})
