/**
 * Configuration Vite : React, Tailwind CSS (v4, via plugin Vite) et PWA.
 */
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // PWA : génère le manifest (installation sur l'écran d'accueil iPhone)
    // et un service worker qui met en cache l'app (pas les données Supabase).
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Arvernes Homes Clean',
        short_name: 'AH Clean',
        description: 'Logements, réservations et missions ménage',
        lang: 'fr',
        theme_color: '#0d9488',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Toute navigation retombe sur index.html (routing côté client)…
        navigateFallback: '/index.html',
        // … sauf les routes servies par les fonctions serveur (functions/).
        navigateFallbackDenylist: [/^\/api\//, /^\/ical\//, /^\/etat-des-lieux\//],
      },
    }),
  ],
})
