import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Lokalt kører serveren (npm run dev:server) på port 3001.
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
