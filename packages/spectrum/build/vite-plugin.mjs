import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (relative) => readFileSync(`${ROOT}${relative}`)

const FAVICONS = {
  'favicon.ico': 'brand/favicons/favicon.ico',
  'favicon-dark.svg': 'brand/favicons/favicon-dark.svg',
  'favicon-light.svg': 'brand/favicons/favicon-light.svg',
  'apple-touch-icon.png': 'brand/favicons/apple-touch-icon.png',
}

// The avatar artwork is full-bleed with the mark inside the maskable safe zone, so one file
// serves both the `any` and `maskable` purposes.
const PWA_ICONS = {
  'pwa-192.png': 'brand/exports/avatar-dark-192.png',
  'pwa-512.png': 'brand/exports/avatar-dark-512.png',
  'pwa-maskable-512.png': 'brand/exports/avatar-dark-512.png',
}

export const manifestIcons = [
  { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
]

const CONTENT_TYPES = { '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }

const MEDIA = {
  dark: '(prefers-color-scheme: dark)',
  light: '(prefers-color-scheme: light)',
}

/** Canvas colors per theme, read from the generated token output (run `build` first). */
export function themeColors() {
  const colors = {}
  for (const theme of ['dark', 'light']) {
    const file = `${ROOT}dist/json/tokens.${theme}.json`
    if (!existsSync(file)) {
      throw new Error('@cer10ai/spectrum is not built. Run `pnpm --filter @cer10ai/spectrum build`.')
    }
    colors[theme] = JSON.parse(readFileSync(file, 'utf8'))['bg.canvas'].value
  }
  return colors
}

/**
 * Shared head, icon and theme wiring for cer10 apps: a no-flash theme script (external, so it
 * passes a `default-src 'self'` CSP), light/dark `theme-color` and favicons from the brand kit.
 * Pass `pwa: true` to also ship the installable-app icons.
 */
export function spectrum({ pwa = false } = {}) {
  const files = { ...FAVICONS, ...(pwa ? PWA_ICONS : {}) }
  const init = read('src/theme/init.js')
  const initPath = `assets/theme-init-${createHash('sha256').update(init).digest('hex').slice(0, 8)}.js`
  const colors = themeColors()

  return {
    name: 'cer10ai-spectrum',

    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? '').split('?')[0].slice(1)
        if (path === initPath) {
          response.setHeader('Content-Type', 'text/javascript')
          response.end(init)
        } else if (files[path]) {
          response.setHeader('Content-Type', CONTENT_TYPES[path.slice(path.lastIndexOf('.'))])
          response.end(read(files[path]))
        } else {
          next()
        }
      })
    },

    generateBundle() {
      this.emitFile({ type: 'asset', fileName: initPath, source: init })
      for (const [fileName, source] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName, source: read(source) })
      }
    },

    transformIndexHtml: {
      order: 'post',
      handler: () => [
        { tag: 'script', attrs: { src: `/${initPath}` }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'color-scheme', content: 'dark light' }, injectTo: 'head' },
        ...['dark', 'light'].map((scheme) => ({
          tag: 'meta',
          attrs: {
            name: 'theme-color',
            content: colors[scheme],
            media: MEDIA[scheme],
            'data-c10-scheme': scheme,
            'data-c10-media': MEDIA[scheme],
          },
          injectTo: 'head',
        })),
        { tag: 'link', attrs: { rel: 'icon', href: '/favicon.ico', sizes: '48x48' }, injectTo: 'head' },
        ...['dark', 'light'].map((scheme) => ({
          tag: 'link',
          attrs: { rel: 'icon', href: `/favicon-${scheme}.svg`, type: 'image/svg+xml', media: MEDIA[scheme] },
          injectTo: 'head',
        })),
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }, injectTo: 'head' },
      ],
    },
  }
}
