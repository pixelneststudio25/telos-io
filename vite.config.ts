import { readFileSync, writeFileSync } from 'node:fs'
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { precachePlugin } from './scripts/precache.mjs'
import { apkRepo, installPagePlugin } from './scripts/release.mjs'

/** Link previews don't run scripts, so each league theme gets its own copy of the page with its own picture and words. */
function joinPagesPlugin() {
  return {
    name: 'telos-join-pages', apply: 'build' as const, enforce: 'post' as const,
    writeBundle(options: { dir?: string }) {
      const dir = options.dir ?? 'dist'
      const page = readFileSync(`${dir}/index.html`, 'utf8')
      for (let n = 1; n <= 5; n++) writeFileSync(`${dir}/join-${n}.html`, page
        .replace(/og-share\.jpg\?v=\d+/g, `og/league-${n}.jpg`)
        .replace(/((?:og|twitter):title" content=")[^"]*/g, '$1You’re invited to a Telos league')
        .replace(/((?:og|twitter):description" content=")[^"]*/g, '$1Lock in together. Same weeks, your own habits, one leaderboard.')
        .replace(/((?:og|twitter):image:alt" content=")[^"]*/g, '$1A mountain under the words Lock in together')
        .replace(/(og:image:width" content=")\d+/, '$11200').replace(/(og:image:height" content=")\d+/, '$1630')
        .replace(/\s*<meta property="og:url"[^>]*>/, ''))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), installPagePlugin(), joinPagesPlugin(), precachePlugin()],
  define: { __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)), __APK_REPO__: JSON.stringify(apkRepo()), __BUILD_NUMBER__: JSON.stringify(Number(process.env.BUILD_NUMBER ?? 0)) },
  test: { globals: true, environment: 'node', setupFiles: ['fake-indexeddb/auto', './tests/setup.ts'], include: ['tests/**/*.test.{ts,tsx}'] },
})
