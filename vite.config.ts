/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: { globals: true, environment: 'node', setupFiles: ['fake-indexeddb/auto', './tests/setup.ts'], include: ['tests/**/*.test.{ts,tsx}'] },
})
