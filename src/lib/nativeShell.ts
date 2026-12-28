import { App } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'

/** Back button and status bar for the Android app. */
export function startNativeShell() {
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
