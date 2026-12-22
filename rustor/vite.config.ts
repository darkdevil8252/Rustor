import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    target: 'esnext',
    // Monaco Editor workers need to be separate chunks
    rollupOptions: {
      output: {
        manualChunks: {
          'monaco-editor': ['monaco-editor'],
        },
      },
    },
    // Copy Monaco workers to dist
    assetsDir: 'assets',
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: 'localhost',
    hmr: {
      port: 1420,
      protocol: 'ws',
      host: 'localhost',
      clientPort: 1420
    },
  },
  envPrefix: ['VITE_', 'TAURI_'],
  // Monaco Editor web worker configuration
  worker: {
    format: 'es',
    plugins: () => [
      {
        name: 'monaco-worker-loader',
        transform(code, id) {
          if (id.includes('monaco-editor') && id.endsWith('.js')) {
            // Ensure workers are treated as ES modules
            return { code, map: null };
          }
        },
      },
    ],
  },
})