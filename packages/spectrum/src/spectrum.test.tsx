import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Button, Logo } from '.'

afterEach(cleanup)

describe('Button', () => {
  it('renders a link when href is set', () => {
    render(<Button href="/go">Go</Button>)
    expect(screen.getByRole('link', { name: 'Go' })).toHaveAttribute('href', '/go')
  })

  it('renders a non-submitting button otherwise', () => {
    render(<Button variant="secondary">Act</Button>)
    const button = screen.getByRole('button', { name: 'Act' })
    expect(button).toHaveAttribute('type', 'button')
    expect(button).toHaveAttribute('data-variant', 'secondary')
  })
})

describe('Logo', () => {
  it('links to the given href with the label as its accessible name', () => {
    render(<Logo href="https://cer10.ai" />)
    expect(screen.getByRole('link', { name: 'cer10' })).toHaveAttribute('href', 'https://cer10.ai')
  })
})
