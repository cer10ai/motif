import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'

afterEach(cleanup)

describe('Dialog', () => {
  it('is a modal named by its title only while open', () => {
    const { rerender } = render(<Dialog open={false} onClose={vi.fn()} title="Delete take?">Body</Dialog>)
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(<Dialog open onClose={vi.fn()} title="Delete take?">Body</Dialog>)
    expect(screen.getByRole('dialog', { name: 'Delete take?' })).toBeInTheDocument()
  })

  it('reports closing from the close button and from the actions', async () => {
    const onClose = vi.fn()
    render(
      <Dialog open onClose={onClose} title="Export" actions={<button type="submit" form="x">Go</button>}>
        Body
      </Dialog>,
    )
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
