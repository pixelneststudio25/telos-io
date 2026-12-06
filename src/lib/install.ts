import { useSyncExternalStore } from 'react'

/** Install support: Android's install prompt, and plain guidance for iPhone, where the browser has none. Tiny and dependency-free. */
export const INSTALL_DISMISS_KEY = 'telos.installDismissed'
export const INSTALL_DISMISS_DAYS = 30

interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallEvent | null = null
let installedNow = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/**
 * Listens for the browser's install offer. Start it before the app renders: the event can fire early and only once.
 * The browser's own mini-bar is held back so the offer appears where we choose (You).
 */
export function startInstallCapture(target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): () => void {
  const onOffer = (e: Event) => { e.preventDefault(); deferred = e as InstallEvent; emit() }
  const onInstalled = () => { deferred = null; installedNow = true; emit() }
  target.addEventListener('beforeinstallprompt', onOffer)
  target.addEventListener('appinstalled', onInstalled)
  return () => { target.removeEventListener('beforeinstallprompt', onOffer); target.removeEventListener('appinstalled', onInstalled) }
}

export const isStandalone = (): boolean =>
  installedNow ||
  (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) ||
  (typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true)

export type InstallMode = 'installed' | 'prompt' | 'ios' | 'none'
export function installMode(ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''): InstallMode {
  if (isStandalone()) return 'installed'
  if (deferred) return 'prompt'
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios'
  return 'none'
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useInstallMode = (): InstallMode => useSyncExternalStore(subscribe, () => installMode(), () => 'none')

/** Shows the browser's install dialog. The offer can only be used once. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred
  if (!e) return 'unavailable'
  deferred = null
  emit()
  try { await e.prompt(); return (await e.userChoice).outcome } catch { return 'unavailable' }
}

/** "Not now" hides the card for 30 days. With storage unavailable it stays hidden, so it never nags. */
export function installDismissed(now = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(INSTALL_DISMISS_KEY))
    return at > 0 && now - at < INSTALL_DISMISS_DAYS * 86_400_000
  } catch { return true }
}
export const dismissInstall = (now = Date.now()) => { try { localStorage.setItem(INSTALL_DISMISS_KEY, String(now)) } catch { /* storage unavailable */ } }

/** Test helper: forget any captured offer. */
export const resetInstallForTests = () => { deferred = null; installedNow = false; emit() }
