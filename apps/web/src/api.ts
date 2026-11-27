export interface User {
  sub: string
  email: string
  name: string | null
}

/** Resolves to the signed-in user, or null when not authenticated. */
export async function fetchMe(): Promise<User | null> {
  const resp = await fetch('/api/me', { credentials: 'same-origin' })
  if (resp.status === 401) return null
  if (!resp.ok) throw new Error(`Unexpected response: ${resp.status}`)
  return (await resp.json()) as User
}

export async function logout(): Promise<void> {
  const resp = await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' })
  if (!resp.ok) throw new Error(`Logout failed: ${resp.status}`)
}
