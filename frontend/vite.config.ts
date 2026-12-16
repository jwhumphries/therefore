import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The compose service that runs the Go server.
const backend = 'http://app:8080';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../internal/static/dist',
    // public/.gitkeep is copied back after the empty, keeping the embed dir tracked.
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    allowedHosts: ['vite'],
    proxy: {
      '/api': {target: backend},
      '/healthz': {target: backend},
      '/robots.txt': {target: backend},
      '/sitemap.xml': {target: backend},
      // Post bundle assets, e.g. /posts/my-post/diagram.svg
      '^/posts/[^/]+/[^/]+\\.[^/]+$': {target: backend},
    },
  },
});
