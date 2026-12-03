import { useSyncExternalStore } from 'react'

export type Route = { name: 'takes' } | { name: 'take'; projectId: string }

export function parseRoute(hash: string): Route {
  const match = /^#\/takes\/([^/?#]+)/.exec(hash)
  return match?.[1] ? { name: 'take', projectId: decodeURIComponent(match[1]) } : { name: 'takes' }
}

export const takePath = (projectId: string) => `/takes/${encodeURIComponent(projectId)}`

export function navigate(path: string) {
  window.location.hash = path
}

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return parseRoute(hash)
}
