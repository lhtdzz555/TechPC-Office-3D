import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'shared'),
    },
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        // Keep JSX and shared CommonJS helpers in the initial UI bundle.
        // Grouping transitive dependencies of drei here forced WebGL onto the dashboard.
        manualChunks(id) {
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers.js') || /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|zustand)\//.test(id)) return 'vendor-react';
          if (/node_modules\/(three|@react-three)\//.test(id)) return 'vendor-three';
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
