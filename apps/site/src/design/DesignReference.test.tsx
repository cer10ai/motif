import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DesignReference } from './DesignReference'
import type { Token, TokenMap } from './tokens'

afterEach(cleanup)

const token = (cssVar: string, value: string, reference: string | null = null, type = 'color'): Token => ({
  type,
  value,
  reference,
  cssVar,
  description: null,
})

const dark: TokenMap = {
  'color.violet.400': token('--c10-color-violet-400', '#a78bfa'),
  'bg.canvas': token('--c10-bg-canvas', '#101016', 'color.neutral.950'),
  'space.4': token('--c10-space-4', '1rem', null, 'dimension'),
}
const light: TokenMap = { 'bg.canvas': token('--c10-bg-canvas', '#f0eff5', 'color.neutral.100') }
const motif: TokenMap = { 'motif.track.drums': token('--c10-motif-track-drums', '#f5b971', 'color.amber.400') }

describe('DesignReference', () => {
  it('lists semantic tokens with what each theme references', () => {
    render(<DesignReference dark={dark} light={light} motif={motif} />)
    const row = screen.getByText('--c10-bg-canvas').closest('tr')!
    expect(within(row).getByText('color.neutral.950')).toBeInTheDocument()
    expect(within(row).getByText('color.neutral.100')).toBeInTheDocument()
  })

  it('shows the scales and the Motif product tokens', () => {
    render(<DesignReference dark={dark} light={light} motif={motif} />)
    expect(screen.getByRole('heading', { name: 'violet' })).toBeInTheDocument()
    expect(screen.getByText('motif.track.drums')).toBeInTheDocument()
  })

  it('includes the component gallery', () => {
    render(<DesignReference dark={dark} light={light} motif={motif} />)
    expect(screen.getByRole('toolbar', { name: 'Transport' })).toBeInTheDocument()
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument()
  })
})
