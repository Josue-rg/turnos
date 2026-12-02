import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/', // el proxy sirve este frontend en la raíz de su subdominio
  server: {
    host: true,
    port: 5173,
    // En desarrollo local, /api se manda al backend. En producción lo
    // resuelve nginx. El código siempre llama a "/api": una sola ruta.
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
