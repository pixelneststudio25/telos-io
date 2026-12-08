/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { precachePlugin } from './scripts/precache.mjs'

export default defineConfig({
  plugins: [react(), tailwindcss(), precachePlugin()],
  test: { globals: true, environment: 'node', setupFiles: ['fake-indexeddb/auto', './tests/setup.ts'], include: ['tests/**/*.test.{ts,tsx}'] },
})
