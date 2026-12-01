import type { Plugin } from 'vite'

export interface ManifestIcon {
  src: string
  sizes: string
  type: string
  purpose: 'any' | 'maskable'
}

export const manifestIcons: ManifestIcon[]

export function themeColors(): { dark: string; light: string }

export function spectrum(options?: { pwa?: boolean }): Plugin
