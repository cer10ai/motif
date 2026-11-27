import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

const user = { sub: '1', email: 'me@example.com', name: 'Me' }

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init))),
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('shows a sign-in link when not authenticated', async () => {
    mockFetch(() => new Response(null, { status: 401 }))
    render(<App />)
    const link = await screen.findByRole('link', { name: /sign in with google/i })
    expect(link).toHaveAttribute('href', '/auth/login')
  })

  it('shows the signed-in user and signs out', async () => {
    mockFetch((url) =>
      url === '/api/me' ? Response.json(user) : new Response(null, { status: 204 }),
    )
    render(<App />)
    expect(await screen.findByText(/me@example.com/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /sign out/i }))
    expect(await screen.findByRole('link', { name: /sign in/i })).toBeInTheDocument()
  })

  it('shows an error when the server is unreachable', async () => {
    mockFetch(() => new Response(null, { status: 500 }))
    render(<App />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
