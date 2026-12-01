import { spectrum } from '@cer10ai/spectrum/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), spectrum()],
  server: { port: 5174 },
  build: {
    // The design reference is a second page, served at /design/.
    rollupOptions: {
      input: { main: 'index.html', design: 'design/index.html' },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: false,
  },
})
