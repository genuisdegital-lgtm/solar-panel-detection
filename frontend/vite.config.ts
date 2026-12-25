import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      // The entry chunk is React, React Router and TanStack Query (~176 kB gzip); pages and Recharts are lazy chunks.
      chunkSizeWarningLimit: 600,
    },
    server: {
      // Forwards /api to the FastAPI backend during development (avoids CORS).
      proxy: { '/api': { target: env.VITE_DEV_PROXY_TARGET ?? 'http://localhost:8000', changeOrigin: true } },
    },
  }
})
