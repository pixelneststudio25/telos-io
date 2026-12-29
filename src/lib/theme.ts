import type { Settings } from '../domain/types'

let first = true
const FADE_MS = 300
// Keep in step with --bg in app.css. The phone paints its status bar with this color.
const BAR = { light: '#FAFBFD', dark: '#0B1220' }
let chosen: Settings['theme'] = 'device'
let watching = false

function paintBars() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark(chosen) ? BAR.dark : BAR.light)
}

/**
 * Apply the theme to the page. After the first call, a change cross-fades colors for 300 ms
 * (a short-lived attribute turns on color transitions). Reduced motion switches instantly.
 */
export function applyTheme(theme: Settings['theme'], root: HTMLElement = document.documentElement) {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const current = root.dataset.theme ?? 'device'
  if (!first && !reduced && current !== theme) {
    root.dataset.fading = ''
    setTimeout(() => { delete root.dataset.fading }, FADE_MS + 40)
  }
  first = false
  if (theme === 'device') delete root.dataset.theme
  else root.dataset.theme = theme
  chosen = theme
  try { localStorage.setItem('telos.theme', theme) } catch { /* storage unavailable */ } // read by the loading screen
  paintBars()
  // A "device" setting follows the phone, so repaint when the phone switches.
  if (!watching && typeof matchMedia === 'function') {
    watching = true
    matchMedia('(prefers-color-scheme: dark)')?.addEventListener?.('change', paintBars)
  }
}

/** Whether the page is showing the dark theme right now (a "device" setting follows the phone). */
export const isDark = (theme: 'device' | 'light' | 'dark'): boolean =>
  theme === 'dark' || (theme === 'device' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches)
