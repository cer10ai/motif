import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Icon, iconPaths, type IconName } from '..'

afterEach(cleanup)

const names = Object.keys(iconPaths) as IconName[]

describe('icon set', () => {
  it.each(names)('%s has well-formed path data within the 24px grid', (name) => {
    expect(iconPaths[name].length).toBeGreaterThan(0)
    for (const d of iconPaths[name]) {
      expect(d).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9\s.,-]+$/)
      const numbers = d.match(/-?\d*\.?\d+/g)!.map(Number)
      expect(Math.max(...numbers)).toBeLessThanOrEqual(24)
    }
  })

  it('has no duplicate drawings', () => {
    const drawings = names.map((name) => iconPaths[name].join('|'))
    expect(new Set(drawings).size).toBe(names.length)
  })
})

describe('Icon', () => {
  it('is decorative unless labelled', () => {
    const { container } = render(<Icon name="play" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    cleanup()
    render(<Icon name="play" label="Play" />)
    expect(screen.getByRole('img', { name: 'Play' })).toBeInTheDocument()
  })
})
