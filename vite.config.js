import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const apiTarget = process.env.VITE_API_TARGET || 'http://127.0.0.1:3001';

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/socket.io': {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('lucide')) return 'vendor-icons';
            if (id.includes('socket.io') || id.includes('engine.io') || id.includes('axios')) return 'vendor-net';
            if (id.includes('vue')) return 'vendor-vue';
            return 'vendor';
          }
          if (id.includes('src/data/conquestRenderer.js') || id.includes('src/data/battleAssetManager.js')) {
            return 'battle-renderer';
          }
          if (id.includes('src/data/conquestEngine.js')) {
            return 'battle-engine';
          }
          return undefined;
        },
      },
    },
  },
});
