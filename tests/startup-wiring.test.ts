import { expect, it } from 'vitest'

const raw = (glob: Record<string, string>) => Object.values(glob)[0] ?? ''

it('main.tsx starts the install capture before React renders', () => {
  const main = raw(import.meta.glob('../src/main.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
  const capture = main.indexOf('startInstallCapture()')
  const render = main.indexOf('createRoot(')
  expect(capture).toBeGreaterThan(-1)
  expect(render).toBeGreaterThan(-1)
  expect(capture).toBeLessThan(render)
})

it('vite.config.ts registers the precache plugin so the service worker is stamped on build', () => {
  const config = raw(import.meta.glob('../vite.config.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
  expect(config).toContain("from './scripts/precache.mjs'")
  expect(config).toMatch(/plugins:\s*\[[^\]]*precachePlugin\(\)/)
})
