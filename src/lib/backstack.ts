import { useEffect, useRef } from 'react'

/**
 * Makes the phone's Back button and back gesture work inside the app.
 *
 * Every open sheet or detail page is a "layer": opening one adds a browser history entry, and Back closes the
 * top layer. With no layer open, Back steps through the tabs in the order they were visited. On the first
 * tab the first Back asks to press again, and a second Back within a few seconds leaves the app.
 */
type Layer = { close: () => void }
const layers: Layer[] = []
let suppress = 0
let installed = false
let tabHandler: ((state: unknown) => void) | null = null

function onPop(e: PopStateEvent) {
  if (suppress > 0) { suppress--; return }
  const top = layers.pop()
  if (top) { top.close(); return }
  tabHandler?.(e.state)
}
function install() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('popstate', onPop)
}

/** Open a layer. Returns a function to call when the layer closes by any route other than Back. */
export function pushLayer(close: () => void): () => void {
  install()
  const layer: Layer = { close }
  layers.push(layer)
  history.pushState({ telos: 'layer' }, '')
  return () => {
    const i = layers.indexOf(layer)
    if (i === -1) return // closed by Back: its history entry is already gone
    layers.splice(i, 1)
    suppress++
    history.back()
  }
}

export type TabEntry = { telos: 'top'; tab: string }
const isTop = (s: unknown): s is TabEntry => !!s && typeof s === 'object' && (s as { telos?: string }).telos === 'top'
export const EXIT_WINDOW_MS = 2500

/** Set up the root + first-tab entries and route Back between tabs. Returns the cleanup and a function to record a tab change. */
export function startTabHistory(opts: { first: string; onTab: (tab: string) => void; onArm: () => void }) {
  install()
  if (!isTop(history.state) || (history.state as { telos?: string }).telos !== 'top') {
    history.replaceState({ telos: 'root' }, '')
  }
  history.pushState({ telos: 'top', tab: opts.first } satisfies TabEntry, '')
  let armedAt = 0
  tabHandler = (state) => {
    if (isTop(state)) { opts.onTab(state.tab); return }
    // Back reached the root entry: ask once, then let the next Back leave.
    if (Date.now() - armedAt < EXIT_WINDOW_MS) { armedAt = 0; history.back(); return }
    armedAt = Date.now()
    opts.onArm()
    history.pushState({ telos: 'top', tab: opts.first } satisfies TabEntry, '')
    opts.onTab(opts.first)
  }
  return {
    record: (tab: string) => history.pushState({ telos: 'top', tab } satisfies TabEntry, ''),
    stop: () => { tabHandler = null },
  }
}

/** A detail page that Back should close: active while the page is open. */
export function useBackLayer(active: boolean, onClose: () => void) {
  const ref = useRef(onClose)
  ref.current = onClose
  useEffect(() => (active ? pushLayer(() => ref.current()) : undefined), [active])
}
