import { defineConfig } from 'vite';
const port = Number(process.env.PORT) || 5200; // a second checkout can run beside the main one
export default defineConfig({
  base: './',
  cacheDir: process.env.VITE_CACHE || 'node_modules/.vite',
  server: { port, host: '127.0.0.1', strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
  worker: { format: 'es' },
});
