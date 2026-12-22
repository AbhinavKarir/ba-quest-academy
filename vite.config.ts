/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fontPreload } from './scripts/fontPreload.ts'

// https://vite.dev/config/
export default defineConfig({
  base: '/ba-quest-academy/',
  plugins: [react(), fontPreload()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
