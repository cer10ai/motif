import { useEffect, useState } from 'react'
import { fetchMe, logout, type User } from './api'

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; user: User | null }

export default function App() {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    fetchMe()
      .then((user) => setState({ status: 'ready', user }))
      .catch(() => setState({ status: 'error' }))
  }, [])

  async function onLogout() {
    await logout()
    setState({ status: 'ready', user: null })
  }

  return (
    <main>
      <h1>cer10.ai</h1>
      {state.status === 'loading' && <p>Loading…</p>}
      {state.status === 'error' && <p role="alert">Could not reach the server. Try again later.</p>}
      {state.status === 'ready' && !state.user && (
        <p>
          {/* A full navigation, so the browser follows the identity provider redirect. */}
          <a className="button" href="/auth/login">
            Sign in with Google
          </a>
        </p>
      )}
      {state.status === 'ready' && state.user && (
        <>
          <p>Signed in as {state.user.email}</p>
          <button type="button" onClick={onLogout}>
            Sign out
          </button>
        </>
      )}
    </main>
  )
}
