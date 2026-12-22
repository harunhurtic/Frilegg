/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Søkemotorsynlighet som krever den offentlige adressen (canonical, delingsbilde, sitemap). Adressen oppgis ved bygging:
 * `SIDE_URL=https://frilegg.no/ npm run build`. Uten den utelates de, i stedet for å peke på en adresse som kanskje er feil.
 * robots.txt lages alltid (med lenke til sitemapen når adressen er kjent).
 */
function seo(): Plugin {
  const rå = process.env.SIDE_URL?.trim()
  const url = rå ? rå.replace(/\/?$/, '/') : ''
  return {
    name: 'frilegg-seo',
    transformIndexHtml(html) {
      const tagger = url
        ? `<link rel="canonical" href="${url}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${url}icon-512.png" />
    <meta name="twitter:image" content="${url}icon-512.png" />`
        : ''
      return html.replace('<!--SEO-URL-->', tagger)
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n${url ? `\nSitemap: ${url}sitemap.xml\n` : ''}` })
      if (url) {
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${url}</loc>\n  </url>\n</urlset>\n`,
        })
      }
    },
  }
}

// Appen publiseres på eget domene (frilegg.no) via GitHub Pages, så den ligger på rot.
export default defineConfig({
  base: '/',
  plugins: [
    react(),
    seo(),
    VitePWA({
      registerType: 'prompt',
      // Registreringen gjøres i src/components/oppdatering.ts, som også viser «Ny versjon»-varselet.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon.ico', 'favicon-16.png', 'favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Frilegg – Kvalitativ dataanalyse, lokalt i nettleseren',
        short_name: 'Frilegg',
        description: 'Gratis, lokalt verktøy for kvalitativ dataanalyse. Alt blir på din maskin.',
        lang: 'nb',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#1e2022',
        theme_color: '#1e2022',
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Store medie- og modellfiler håndteres av appen selv (OPFS), ikke av
        // service workerens precache.
        // Databasen (SQLite som WebAssembly) må ligge i precachen, ellers starter ikke appen uten nett. Den store kjøretiden til KI-modellene
        // (ca. 27 MB) er for stor for precachen og hentes og lagres første gang den brukes (runtimeCaching under).
        globPatterns: ['**/*.{js,css,html,svg,woff2,wasm}'],
        globIgnores: ['**/ort-wasm*.wasm'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }: { url: URL }) => url.pathname.endsWith('.wasm'),
            handler: 'CacheFirst',
            options: { cacheName: 'wasm', expiration: { maxEntries: 6 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    // @sqlite.org/sqlite-wasm bruker top-level await og egne wasm-filer som
    // ikke tåler Vites forhåndsbunting.
    exclude: ['@sqlite.org/sqlite-wasm'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['**/node_modules/**', '**/e2e/**'],
  },
})
