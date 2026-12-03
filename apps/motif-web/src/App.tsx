import { Button, Panel, ThemeToggle } from '@cer10ai/spectrum'
import { useEffect, useState } from 'react'
import { fetchMe, logout, onUnauthorized, type User } from './api'
import { useRoute } from './router'
import { TakeDetail } from './takes/TakeDetail'
import { TakesView } from './takes/TakesView'

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; user: User | null }

export default function App() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const route = useRoute()

  useEffect(() => {
    fetchMe()
      .then((user) => setState({ status: 'ready', user }))
      .catch(() => setState({ status: 'error' }))
    // An expired session on any API call returns to the sign-in view.
    return onUnauthorized(() => setState({ status: 'ready', user: null }))
  }, [])

  async function onLogout() {
    await logout()
    setState({ status: 'ready', user: null })
  }

  const user = state.status === 'ready' ? state.user : null

  return (
    <main>
      <header className="app-header">
        <h1>Motif</h1>
        <ThemeToggle />
      </header>
      {state.status === 'loading' && <p>Loading…</p>}
      {state.status === 'error' && <p role="alert">Could not reach the server. Try again later.</p>}
      {state.status === 'ready' && !user && (
        <Panel className="app-panel">
          {/* A full navigation, so the browser follows the identity provider redirect. */}
          <Button href="/auth/login">Sign in with Google</Button>
        </Panel>
      )}
      {user && (
        <>
          <div className="app-user">
            <p>Signed in as {user.email}</p>
            <Button variant="ghost" size="sm" onClick={onLogout}>
              Sign out
            </Button>
          </div>
          {route.name === 'take' ? (
            <TakeDetail key={route.projectId} projectId={route.projectId} />
          ) : (
            <TakesView />
          )}
        </>
      )}
    </main>
  )
}
