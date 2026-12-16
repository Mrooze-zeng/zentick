import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function stampServiceWorker(): Plugin {
  return {
    name: 'stamp-service-worker',
    closeBundle() {
      const swPath = path.resolve(__dirname, 'dist/sw.js');
      if (fs.existsSync(swPath)) {
        const buildId = Date.now().toString(36);
        const content = fs.readFileSync(swPath, 'utf8').replace('__ZENTICK_BUILD_ID__', buildId);
        fs.writeFileSync(swPath, content, 'utf8');
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), stampServiceWorker()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ['lightweight-charts'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
