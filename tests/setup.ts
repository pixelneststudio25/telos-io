import { MotionGlobalConfig } from 'motion/react'
import { afterEach, beforeEach, vi } from 'vitest'

MotionGlobalConfig.skipAnimations = true
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
}

/**
 * Newer Node versions (25+) ship an experimental built-in `localStorage` that is
 * missing or non-functional unless Node starts with `--localstorage-file`. It
 * shadows jsdom's, so tests that touch storage fail on some machines (Vercel)
 * and pass on others. Install a small in-memory Storage whenever the global one
 * is not fully usable, so tests behave the same on every Node version.
 */
function createMemoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() { return m.size },
    clear: () => m.clear(),
    getItem: (k: string) => (m.has(String(k)) ? (m.get(String(k)) as string) : null),
    key: (i: number) => Array.from(m.keys())[i] ?? null,
    removeItem: (k: string) => { m.delete(String(k)) },
    setItem: (k: string, v: string) => { m.set(String(k), String(v)) },
  } as Storage
}

function storageWorks(): boolean {
  try {
    const s = globalThis.localStorage
    if (!s || typeof s.setItem !== 'function' || typeof s.getItem !== 'function' || typeof s.removeItem !== 'function' || typeof s.clear !== 'function') return false
    s.setItem('__telos_probe__', '1')
    const ok = s.getItem('__telos_probe__') === '1'
    s.removeItem('__telos_probe__')
    return ok
  } catch { return false }
}

if (!storageWorks()) {
  const shim = createMemoryStorage()
  const targets: object[] = [globalThis]
  if (typeof window !== 'undefined' && (window as object) !== globalThis) targets.push(window)
  for (const t of targets) Object.defineProperty(t, 'localStorage', { configurable: true, enumerable: true, writable: true, value: shim })
}

// Insights remember the last one shown on this device. Keep tests independent.
afterEach(() => { if (storageWorks()) localStorage.clear() })

/**
 * Push delivery reads three VITE_ settings. Vercel (and a developer's .env) may provide them, which would make
 * tests behave differently from one machine to the next. Every test starts with them blank; a test that needs
 * them sets them itself with vi.stubEnv, and the blanks are applied again before the next test.
 */
const PUSH_ENV = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_VAPID_PUBLIC_KEY']
beforeEach(() => { for (const k of PUSH_ENV) vi.stubEnv(k, '') })

// The app fetches some tabs on demand. Load them first so tests can switch tabs without waiting.
if (typeof window !== 'undefined') {
  const { beforeAll } = await import('vitest')
  beforeAll(async () => { const s = await import('../src/app/AppShell'); await Promise.all([s.HabitsScreen.preload(), s.ProgressScreen.preload()]) })
}
