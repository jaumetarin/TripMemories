import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { copiarPublicos } from './build/copiarPublicos.ts'

// https://vite.dev/config/
export default defineConfig({
  build: { copyPublicDir: false },
  plugins: [react(), copiarPublicos()],
  server: {
    proxy: {
      '/api': process.env.BROWSER_TEST_BACKEND || 'http://localhost:8080',
    },
  },
})
