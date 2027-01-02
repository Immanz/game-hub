import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Saves our own files on the phone, so the app opens and you can play the computer with no
    // internet. Every rule is for our own files only, so match server and Supabase requests are never saved.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // UpdateNotice.tsx does it.
      manifest: false, // We have our own in public/.
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        globIgnores: ['games/*/looks/**', 'fonts/**'],
        // Designs and fonts are saved the first time they are used, so nobody downloads a design they
        // never see. A saved file is never checked again: give a changed picture or font a new name.
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /^\/(games\/[^/]+\/looks|fonts)\/.+\.(webp|woff2)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'looks-and-fonts' },
          },
        ],
        clientsClaim: true, // So this already works during the very first visit.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024, // Phaser is bigger than the normal limit.
      },
    }),
  ],
  // Phaser is large, so it is only downloaded when someone opens a game.
  build: { chunkSizeWarningLimit: 1700 },
});
