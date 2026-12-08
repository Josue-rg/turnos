import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * El proyecto vive bajo un subpath del dominio compartido:
 *   prod -> /pro-3/      | test -> /pro-3-test/
 * Se define en build con VITE_BASE_PATH (Dockerfile / docker-compose).
 */
const rawBase = process.env.VITE_BASE_PATH || '/pro-3/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

export default defineConfig({
  plugins: [react()],
  base,
  server: {
    host: true,
    port: 5173,
    // En desarrollo local, /api se manda al backend. En producción lo resuelve
    // el proxy inverso del EC2. El código siempre llama a VITE_API_URL o "/api".
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
