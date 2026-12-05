import type { Settings } from '../domain/types'

let first = true
const FADE_MS = 300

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
}
