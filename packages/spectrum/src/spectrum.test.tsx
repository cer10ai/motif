import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Button, Card, HeroBanner, Logo, Panel, ProvenanceBadge, cssVar } from '.'

afterEach(cleanup)

describe('HeroBanner', () => {
  it('gives image-based artwork an accessible heading and description', () => {
    const { container } = render(
      <HeroBanner title="Create" description="Tools for creative work" imageSrc="/hero.svg" imageWidth={1440} imageHeight={640} />,
    )
    expect(screen.getByRole('region', { name: 'Create' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Create' })).toBeInTheDocument()
    expect(screen.getByText('Tools for creative work')).toBeInTheDocument()
    expect(container.querySelector('img')).toHaveAttribute('src', '/hero.svg')
    expect(container.querySelector('img')).toHaveAttribute('alt', '')
  })
})

describe('Card', () => {
  it('labels its region and preserves content and navigation anchors', () => {
    render(
      <Card id="products" title="Products" icon="monitor">
        <Button href="/products">Browse products</Button>
      </Card>,
    )
    expect(screen.getByRole('region', { name: 'Products' })).toHaveAttribute('id', 'products')
    expect(screen.getByRole('heading', { level: 2, name: 'Products' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse products' })).toHaveAttribute('href', '/products')
  })
})

describe('Button', () => {
  it('renders a link when href is set', () => {
    render(<Button href="/go">Go</Button>)
    expect(screen.getByRole('link', { name: 'Go' })).toHaveAttribute('href', '/go')
  })

  it('renders a non-submitting button otherwise', () => {
    render(<Button variant="ai" size="lg">Act</Button>)
    const button = screen.getByRole('button', { name: 'Act' })
    expect(button).toHaveAttribute('type', 'button')
    expect(button).toHaveAttribute('data-variant', 'ai')
    expect(button).toHaveAttribute('data-size', 'lg')
  })
})

describe('Logo', () => {
  it('links to the given href with the label as its accessible name', () => {
    render(<Logo href="https://cer10.ai" />)
    expect(screen.getByRole('link', { name: 'cer10' })).toHaveAttribute('href', 'https://cer10.ai')
  })

  it('colors the mark with the theme-aware brand tokens', () => {
    const { container } = render(<Logo />)
    const [aperture, wave] = container.querySelectorAll('path')
    expect(aperture.style.stroke).toBe('var(--c10-brand-mark-aperture)')
    expect(wave.style.stroke).toBe('var(--c10-brand-mark-wave)')
  })
})

describe('Panel', () => {
  it('keeps its own class when the caller adds one', () => {
    render(<Panel className="card" aria-label="Card" />)
    expect(screen.getByRole('region', { name: 'Card' })).toHaveClass('c10-panel', 'card')
  })

  it('marks elevated panels', () => {
    render(<Panel elevated aria-label="Details" />)
    expect(screen.getByRole('region', { name: 'Details' })).toHaveAttribute('data-elevated', 'true')
  })
})

describe('ProvenanceBadge', () => {
  it('labels the source in text, not only in color', () => {
    render(<ProvenanceBadge source="ai" />)
    expect(screen.getByText('AI')).toHaveAttribute('data-source', 'ai')
  })
})

describe('cssVar', () => {
  it('returns the var() reference for a token path', () => {
    expect(cssVar('bg.canvas')).toBe('var(--c10-bg-canvas)')
    expect(cssVar('motif.waveform')).toBe('var(--motif-waveform)')
  })
})
