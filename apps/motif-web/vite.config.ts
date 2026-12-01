import { manifestIcons, spectrum, themeColors } from '@cer10ai/spectrum/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const apiTarget = process.env.API_URL ?? 'http://localhost:8000'
const colors = themeColors()

export default defineConfig({
  plugins: [
    react(),
    spectrum({ pwa: true }),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon-dark.svg', 'favicon-light.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Motif',
        short_name: 'Motif',
        description: 'AI-assisted music creation, analysis and experimentation',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: colors.dark,
        theme_color: colors.dark,
        icons: manifestIcons,
      },
      workbox: {
        // Fonts are part of the app shell, so the installed PWA renders correctly offline.
        globPatterns: ['**/*.{js,css,html,woff2}'],
        // Login and API calls must always reach the server, never the app shell.
        navigateFallbackDenylist: [/^\/api\//, /^\/auth\//],
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    proxy: {
      '/api': apiTarget,
      '/auth': apiTarget,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: false,
  },
})
