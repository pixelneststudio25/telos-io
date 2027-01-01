import { App } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { JOIN_INVITE, openLeagues, receiveInvite } from './invite'

const open = (url: string) => {
  if (!receiveInvite(url)) return
  openLeagues()
  window.dispatchEvent(new Event(JOIN_INVITE))
}

/** Back button and status bar for the Android app. */
export function startNativeShell() {
  // Invite links: while the app is running, and the one that started it (once, not again after a reload).
  void App.addListener('appUrlOpen', ({ url }) => open(url))
  void App.getLaunchUrl().then((launch) => {
    if (!launch?.url) return
    try { if (sessionStorage.getItem('telos.launch') === launch.url) return; sessionStorage.setItem('telos.launch', launch.url) } catch { /* storage unavailable */ }
    open(launch.url)
  }).catch(() => {})
  // The app already keeps browser history for sheets and tabs, so Back only has to step through it.
  void App.addListener('backButton', ({ canGoBack }) => { if (canGoBack) window.history.back(); else void App.exitApp() })

  const root = document.documentElement
  const dark = window.matchMedia('(prefers-color-scheme: dark)')
  const paint = () => {
    const theme = root.dataset.theme ?? (dark.matches ? 'dark' : 'light')
    // Style.Dark means light icons for a dark background.
    void StatusBar.setStyle({ style: theme === 'light' ? Style.Light : Style.Dark }).catch(() => {})
  }
  paint()
  new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
  dark.addEventListener('change', paint)
}
