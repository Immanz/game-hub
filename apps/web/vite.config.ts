import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Phaser is large, so it is only downloaded when someone opens a game.
  build: { chunkSizeWarningLimit: 1700 },
});
