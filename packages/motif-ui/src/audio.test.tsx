import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AudioMeter, Transport, Waveform } from './index'

afterEach(cleanup)

describe('Transport', () => {
  it('exposes toggle state and fires its handlers', async () => {
    const onPlay = vi.fn()
    const onStop = vi.fn()
    const onRecord = vi.fn()
    render(<Transport playing recording={false} position="00:12.4" onPlay={onPlay} onStop={onStop} onRecord={onRecord} />)

    const pause = screen.getByRole('button', { name: 'Pause' })
    expect(pause).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(pause)
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await userEvent.click(screen.getByRole('button', { name: 'Record' }))
    expect([onPlay, onStop, onRecord].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1])
    expect(screen.getByRole('status', { name: 'Position' })).toHaveTextContent('00:12.4')
  })

  it('omits optional controls that have no handler', () => {
    render(<Transport playing={false} onPlay={vi.fn()} onStop={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Record' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Loop' })).toBeNull()
  })

  it('omits the play button when there is no play handler', () => {
    render(<Transport playing={false} onStop={vi.fn()} onRecord={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /^(Play|Pause)$/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Record' })).toBeInTheDocument()
  })
})

describe('Waveform', () => {
  it('is described for assistive tech and clamps out-of-range peaks', () => {
    const { container } = render(<Waveform peaks={[0, 2, -1, Number.NaN]} label="Melody, 12 seconds" />)
    expect(screen.getByRole('img', { name: 'Melody, 12 seconds' })).toBeInTheDocument()
    // Peak 2 clamps to full height (0..100); -1 and NaN clamp to a zero-height bar.
    expect(container.querySelector('path')).toHaveAttribute(
      'd',
      'M0.5 50V50M1.5 0V100M2.5 50V50M3.5 50V50',
    )
  })

  it('draws the playhead only when given a position', () => {
    const { container, rerender } = render(<Waveform peaks={[0.5, 0.5]} label="w" />)
    expect(container.querySelector('[data-part="playhead"]')).toBeNull()
    rerender(<Waveform peaks={[0.5, 0.5]} label="w" playhead={0.5} />)
    expect(container.querySelector('[data-part="playhead"]')).toHaveAttribute('x1', '1')
  })
})

describe('AudioMeter', () => {
  it.each([
    [0.3, 'low'],
    [0.8, 'high'],
    [0.99, 'clip'],
  ])('level %s is in the %s zone', (level, zone) => {
    render(<AudioMeter level={level} label="Input" />)
    const meter = screen.getByRole('meter', { name: 'Input' })
    expect(meter).toHaveAttribute('data-zone', zone)
    expect(meter).toHaveAttribute('aria-valuenow', String(level))
  })

  it('takes thresholds from the caller', () => {
    render(<AudioMeter level={0.5} label="Input" highAt={0.4} clipAt={0.6} />)
    expect(screen.getByRole('meter')).toHaveAttribute('data-zone', 'high')
  })
})
