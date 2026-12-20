import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The SchedulingService's development address (its http launch profile); override with API_PROXY_TARGET.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:54638'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': apiTarget },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: false,
    exclude: ['e2e/**', 'node_modules/**'],
  },
})
