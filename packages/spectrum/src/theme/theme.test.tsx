import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ThemeToggle } from '../ThemeToggle'
import { THEME_STORAGE_KEY, applyTheme, readTheme, setTheme } from './theme'

const metas = () => `
  <meta name="theme-color" content="#101016" media="(prefers-color-scheme: dark)" data-c10-scheme="dark" data-c10-media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#f0eff5" media="(prefers-color-scheme: light)" data-c10-scheme="light" data-c10-media="(prefers-color-scheme: light)">`

const media = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute('media'))

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.head.insertAdjacentHTML('beforeend', metas())
})

afterEach(() => {
  cleanup()
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove())
})

describe('theme preference', () => {
  it('falls back to the system preference for missing or invalid values', () => {
    expect(readTheme()).toBe('system')
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia')
    expect(readTheme()).toBe('system')
  })

  it('persists an explicit choice and clears it for system', () => {
    setTheme('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    setTheme('system')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    expect(document.documentElement).not.toHaveAttribute('data-theme')
  })

  it('only keeps the theme-color meta of an explicit theme active', () => {
    applyTheme('dark')
    expect(media()).toEqual(['all', 'not all'])
    applyTheme('system')
    expect(media()).toEqual(['(prefers-color-scheme: dark)', '(prefers-color-scheme: light)'])
  })
})

describe('no-flash init script', () => {
  const init = readFileSync(join(import.meta.dirname, 'init.js'), 'utf8')

  it.each(['light', 'dark'] as const)('applies a stored %s theme exactly like applyTheme', (theme) => {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
    new Function(init)()
    const fromScript = { attr: document.documentElement.getAttribute('data-theme'), media: media() }

    document.documentElement.removeAttribute('data-theme')
    applyTheme('system')
    applyTheme(theme)
    expect({ attr: document.documentElement.getAttribute('data-theme'), media: media() }).toEqual(fromScript)
  })

  it('leaves the document alone without a stored choice', () => {
    new Function(init)()
    expect(document.documentElement).not.toHaveAttribute('data-theme')
  })
})

describe('ThemeToggle', () => {
  it('reflects and changes the preference', async () => {
    render(<ThemeToggle />)
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')

    act(() => setTheme('system'))
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
  })
})
