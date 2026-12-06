import { useSyncExternalStore } from 'react'

/**
 * The Backgrounds switch. Per device, so it is not part of a backup. On by default.
 * It sets `data-bg` on the root, which the stylesheet uses to show the layer and to drop the plain top wash.
 */
export const BACKGROUNDS_KEY = 'telos.backgrounds'

const read = (): boolean => { try { return localStorage.getItem(BACKGROUNDS_KEY) !== 'off' } catch { return true } }
let on = read()
const listeners = new Set<() => void>()

export function applyBackgroundAttr() {
  if (typeof document !== 'undefined') document.documentElement.dataset.bg = on ? 'on' : 'off'
}

export const getBackgrounds = () => on

export function setBackgrounds(next: boolean) {
  on = next
  try { localStorage.setItem(BACKGROUNDS_KEY, next ? 'on' : 'off') } catch { /* storage unavailable: it still applies for this visit */ }
  applyBackgroundAttr()
  listeners.forEach((l) => l())
}

/** Re-reads storage. Used by tests, and harmless elsewhere. */
export function reloadBackgroundPref() { on = read(); applyBackgroundAttr(); listeners.forEach((l) => l()) }

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useBackgrounds = (): boolean => useSyncExternalStore(subscribe, getBackgrounds, () => true)

applyBackgroundAttr()
