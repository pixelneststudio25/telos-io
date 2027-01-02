import type { Settings } from '../domain/types'

let first = true
const FADE_MS = 300
// Keep in step with --bg in app.css. The phone paints its status bar with this color.
const BAR = { light: '#FAFBFD', dark: '#0B1220' }
let chosen: Settings['theme'] = 'device'
let watching = false

/** Auto: dark from 7 pm to 6 am on the phone's clock. */
const byClock = (hour = new Date().getHours()): 'light' | 'dark' => (hour >= 19 || hour < 6 ? 'dark' : 'light')

function followClock() {
  if (chosen === 'auto' && !document.hidden && document.documentElement.dataset.theme !== byClock()) applyTheme('auto')
}
let clock = false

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
  const shown = theme === 'auto' ? byClock() : theme
  if (!first && !reduced && current !== shown) {
    root.dataset.fading = ''
    setTimeout(() => { delete root.dataset.fading }, FADE_MS + 40)
  }
  first = false
  if (shown === 'device') delete root.dataset.theme
  else root.dataset.theme = shown
  chosen = theme
  try { localStorage.setItem('telos.theme', theme) } catch { /* storage unavailable */ } // read by the loading screen
  paintBars()
  if (!clock && theme === 'auto') {
    clock = true
    setInterval(followClock, 60_000)
    document.addEventListener('visibilitychange', followClock)
  }
  // A "device" setting follows the phone, so repaint when the phone switches.
  if (!watching && typeof matchMedia === 'function') {
    watching = true
    matchMedia('(prefers-color-scheme: dark)')?.addEventListener?.('change', paintBars)
  }
}

/** Whether the page is showing the dark theme right now (a "device" setting follows the phone). */
export const isDark = (theme: Settings['theme']): boolean =>
  theme === 'dark' || (theme === 'auto' && byClock() === 'dark') || (theme === 'device' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches)
