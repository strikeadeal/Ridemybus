import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const production = mode === 'production';
  if (production && (!env.VITE_ROOM_API_URL || !env.VITE_ROOM_CONNECT_ORIGINS)) {
    throw new Error('VITE_ROOM_API_URL and VITE_ROOM_CONNECT_ORIGINS are required for production builds');
  }
  process.env.VITE_ROOM_API_URL ||= 'http://127.0.0.1:8787';
  process.env.VITE_ROOM_CONNECT_ORIGINS ||= 'http://127.0.0.1:8787 ws://127.0.0.1:8787';
  return {
  // Served from a GitHub Pages project subpath: strikeadeal.github.io/Ridemybus/
  // Change this (and the manifest start_url/scope below) if the host path differs.
  base: '/Ridemybus/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,

      // Statically include icons and splash screens in the precache
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-384x384.png',
        'pwa-512x512.png',
        'maskable-512x512.png',
        'splash/*.png',
      ],

      manifest: {
        name: 'Ride the Bus',
        short_name: 'Ride',
        description:
          'Ride the Bus — a back-room card drinking game, built as an installable iPhone PWA.',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#2a1812',
        background_color: '#2a1812',
        start_url: '/Ridemybus/',
        scope: '/Ridemybus/',
        // Relative srcs resolve against the manifest's location (the base path).
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-384x384.png',
            sizes: '384x384',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },

      workbox: {
        // Precache all bundled app assets for full offline support
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],

        // Runtime caching: serve cached responses while revalidating
        runtimeCaching: [
          {
            // Fontsource self-hosted font files bundled by Vite are already
            // in globPatterns; this catches any stray CDN request just in case
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],

        // The app activates waiting workers only on home/lobby/game-over screens.
        skipWaiting: false,
        clientsClaim: true,
      },
    }),
  ],
  };
});
