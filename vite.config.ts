// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [VitePWA({
    strategies: 'generateSW',
    filename: 'sw.js',
    outDir: 'dist/client',
    registerType: 'autoUpdate',
    injectRegister: null,
    devOptions: { enabled: false },
    manifest: false,
    workbox: {
      cacheId: 'hotel-suite',
      clientsClaim: true,
      skipWaiting: true,
      cleanupOutdatedCaches: true,
      importScripts: ['/messaging-sw.js'],
      globPatterns: ['**/*.{js,css,png,jpg,jpeg,webp,svg,ico,woff,woff2}'],
      globIgnores: ['**/sw.js', '**/messaging-sw.js'],
      additionalManifestEntries: [
        // Separate cache key keeps ordinary /auth navigations network-first.
        { url: '/auth?offline-shell=1', revision: null },
        { url: '/manifest.webmanifest', revision: null },
      ],
      navigateFallback: null,
      runtimeCaching: [
        {
          // Never cache RPCs, OAuth callbacks, API responses or authenticated attachments.
          urlPattern: ({ request, url, sameOrigin }) => sameOrigin && request.mode === 'navigate' && !/^\/(?:~oauth|api|_server)(?:\/|$)/.test(url.pathname) && !url.pathname.startsWith('/__') && !url.searchParams.has('_serverFn'),
          handler: 'NetworkFirst',
          options: {
            cacheName: 'hotel-suite-pages-v1',
            cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 30, maxAgeSeconds: 7 * 24 * 60 * 60 },
            precacheFallback: { fallbackURL: '/auth?offline-shell=1' },
          },
        },
        {
          urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.*-[A-Za-z0-9_-]{8,}\.(?:js|css|png|jpe?g|webp|svg|woff2?)$/.test(url.pathname),
          handler: 'CacheFirst',
          options: { cacheName: 'hotel-suite-assets-v1', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 200, maxAgeSeconds: 365 * 24 * 60 * 60 } },
        },
        {
          urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/(?:favicon\.png|apple-touch-icon\.png|pwa-\d+x\d+\.png|maskable-\d+x\d+\.png|manifest\.webmanifest)$/.test(url.pathname),
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'hotel-suite-icons-v1', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 12, maxAgeSeconds: 30 * 24 * 60 * 60 } },
        },
      ],
    },
  })],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
