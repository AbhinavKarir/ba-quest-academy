/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { contentSecurityPolicy } from './scripts/csp.ts'
import { fontPreload } from './scripts/fontPreload.ts'

// https://vite.dev/config/
export default defineConfig({
  base: '/ba-quest-academy/',
  plugins: [react(), fontPreload(), contentSecurityPolicy(process.env.VITE_BOARD_URL)],
  test: {
    // The name-list checks run thousands of names through a real database and are slow on CI.
    testTimeout: 30_000,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
