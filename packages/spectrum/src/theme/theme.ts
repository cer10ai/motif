import { useSyncExternalStore } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

export const THEME_STORAGE_KEY = 'c10-theme'
const THEME_EVENT = 'c10-theme-change'
const PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark']

const isPreference = (value: unknown): value is ThemePreference =>
  PREFERENCES.includes(value as ThemePreference)

export function readTheme(storage: Pick<Storage, 'getItem'> = localStorage): ThemePreference {
  try {
    const value = storage.getItem(THEME_STORAGE_KEY)
    return isPreference(value) ? value : 'system'
  } catch {
    return 'system'
  }
}

/**
 * `system` removes `data-theme` so the `prefers-color-scheme` rules apply. An explicit choice also
 * flips the `theme-color` metas the Vite plugin injects (see `theme/init.js`, which does the same
 * before first paint).
 */
export function applyTheme(preference: ThemePreference, root: HTMLElement = document.documentElement) {
  if (preference === 'system') {
    root.removeAttribute('data-theme')
  } else {
    root.setAttribute('data-theme', preference)
  }
  for (const meta of root.ownerDocument.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"][data-c10-scheme]',
  )) {
    const media =
      preference === 'system'
        ? meta.dataset.c10Media
        : meta.dataset.c10Scheme === preference
          ? 'all'
          : 'not all'
    if (media) meta.setAttribute('media', media)
  }
}

export function setTheme(preference: ThemePreference) {
  try {
    if (preference === 'system') localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Storage can be unavailable (private mode); the choice still applies for this page view.
  }
  applyTheme(preference)
  window.dispatchEvent(new Event(THEME_EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(THEME_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function useTheme(): readonly [ThemePreference, (preference: ThemePreference) => void] {
  const preference = useSyncExternalStore(subscribe, () => readTheme(), () => 'system' as const)
  return [preference, setTheme]
}
