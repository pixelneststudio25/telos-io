import { isNative } from './native'

/** Minimal view of navigator.serviceWorker, so the logic can be tested without a browser. */
export interface SWContainer {
  controller: unknown
  register(url: string): Promise<SWRegistration>
  addEventListener(type: 'controllerchange', fn: () => void): void
}
export interface SWRegistration {
  waiting: { postMessage(m: unknown): void } | null
  installing: { state: string; addEventListener(type: 'statechange', fn: () => void): void } | null
  addEventListener(type: 'updatefound', fn: () => void): void
  update(): Promise<unknown>
}

export interface SWOptions {
  container?: SWContainer | undefined
  enabled?: boolean
  reload?: () => void
  /** Called when a new version is installed and waiting. `apply` switches to it and reloads once. */
  onUpdate: (apply: () => void) => void
}

/**
 * Registers the offline worker (production only) and reports when a newer version is waiting.
 * The first install never reports an update, since there is no older version to replace.
 * Returns a function that stops the background checks.
 */
export function registerServiceWorker(o: SWOptions): () => void {
  const container = o.container ?? (typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? (navigator.serviceWorker as unknown as SWContainer) : undefined)
  // The Android app carries its own files, so it needs no offline worker.
  const enabled = o.enabled ?? (import.meta.env.PROD && !isNative())
  if (!enabled || !container) return () => {}
  const reload = o.reload ?? (() => location.reload())
  let stopped = false
  let reloading = false
  const timers: Array<() => void> = []

  void container.register('/sw.js').then((reg) => {
    if (stopped) return
    const apply = () => {
      if (!reg.waiting) return
      container.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; reload() })
      reg.waiting.postMessage({ type: 'skip-waiting' })
    }
    const announce = () => { if (reg.waiting && container.controller) o.onUpdate(apply) }
    announce()
    reg.addEventListener('updatefound', () => {
      const w = reg.installing
      w?.addEventListener('statechange', () => { if (w.state === 'installed') announce() })
    })
    // Look for a new version when the app comes back to the front, and once an hour while it stays open.
    const check = () => { void reg.update().catch(() => {}) }
    if (typeof document !== 'undefined') {
      const onVisible = () => { if (document.visibilityState === 'visible') check() }
      document.addEventListener('visibilitychange', onVisible)
      timers.push(() => document.removeEventListener('visibilitychange', onVisible))
    }
    const id = setInterval(check, 60 * 60 * 1000)
    timers.push(() => clearInterval(id))
  }).catch(() => { /* no worker: the app still works online */ })

  return () => { stopped = true; timers.forEach((t) => t()) }
}
