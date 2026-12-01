import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'

afterEach(cleanup)

describe('App', () => {
  it('shows the hero banner and Products, Services and Design cards', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Explore. Discover. Create.' })).toBeInTheDocument()
    for (const name of ['Products', 'Services', 'Design']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: 'Explore Spectrum' })).toHaveAttribute('href', '/design/')
  })

  it('links Motif to its own subdomain', () => {
    render(<App />)
    expect(screen.getByRole('link', { name: /open motif/i })).toHaveAttribute(
      'href',
      'https://motif.cer10.ai',
    )
  })

  it('shows an empty state while no services exist', () => {
    render(<App />)
    expect(screen.getByText(/services will be listed here/i)).toBeInTheDocument()
  })
})
