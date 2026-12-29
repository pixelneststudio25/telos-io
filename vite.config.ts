/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { precachePlugin } from './scripts/precache.mjs'
import { apkRepo, installPagePlugin } from './scripts/release.mjs'

export default defineConfig({
  plugins: [react(), tailwindcss(), installPagePlugin(), precachePlugin()],
  define: { __APK_REPO__: JSON.stringify(apkRepo()), __BUILD_NUMBER__: JSON.stringify(Number(process.env.BUILD_NUMBER ?? 0)) },
  test: { globals: true, environment: 'node', setupFiles: ['fake-indexeddb/auto', './tests/setup.ts'], include: ['tests/**/*.test.{ts,tsx}'] },
})
