import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'FinanceTracker',
        short_name: 'Finance',
        description: 'Track spending, manage budgets and plan savings across currencies.',
        theme_color: '#116553',
        background_color: '#f5f8f6',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          // Maskable keeps the glyph inside the safe zone when Android crops it
          // to a circle or squircle.
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Add a transaction', short_name: 'Add', url: '/add' },
          { name: 'Ask the coach', short_name: 'Coach', url: '/coach' },
        ],
      },
      workbox: {
        // The app shell is precached so it opens instantly and works offline.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The main bundle is over the 2MB default.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // Never cache Firestore or auth: the SDK has its own offline layer and
        // caching those responses would serve people stale money.
        navigateFallbackDenylist: [/^\/__/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
        ],
      },
      devOptions: {
        // Off in dev: a service worker caching a hot-reloading app causes more
        // confusion than it's worth.
        enabled: false,
      },
    }),
  ],
})
