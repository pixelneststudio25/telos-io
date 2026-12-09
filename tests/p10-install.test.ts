import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INSTALL_DISMISS_DAYS, INSTALL_DISMISS_KEY, dismissInstall, installDismissed, installMode, iosKind, promptInstall, resetInstallForTests, startInstallCapture } from '../src/lib/install'
import { nextTickable } from '../src/domain/today'
import { dataWith, D, habit, item } from './helpers'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'

function fakeWindow() {
  const l: Record<string, Array<(e: Event) => void>> = {}
  return {
    addEventListener: (t: string, fn: (e: Event) => void) => { (l[t] ??= []).push(fn) },
    removeEventListener: (t: string, fn: (e: Event) => void) => { l[t] = (l[t] ?? []).filter((x) => x !== fn) },
    fire: (t: string, e: Partial<Event> & Record<string, unknown> = {}) => (l[t] ?? []).forEach((fn) => fn({ preventDefault() {}, ...e } as Event)),
  }
}

describe('install mode', () => {
  beforeEach(() => { resetInstallForTests(); vi.stubGlobal('matchMedia', () => ({ matches: false })) })
  afterEach(() => vi.unstubAllGlobals())

  it('is none on a desktop browser with no offer', () => {
    expect(installMode('Mozilla/5.0 (X11; Linux x86_64) Chrome/120')).toBe('none')
  })
  it('shows iPhone guidance in Safari, since iPhone has no install prompt', () => {
    expect(installMode(IPHONE)).toBe('ios')
  })
  it('is installed when the app runs standalone, even on iPhone', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(installMode(IPHONE)).toBe('installed')
  })
  it('holds back the browser mini-bar and offers its own install', async () => {
    const w = fakeWindow()
    startInstallCapture(w as unknown as Window)
    const prevent = vi.fn()
    const prompt = vi.fn(async () => {})
    w.fire('beforeinstallprompt', { preventDefault: prevent, prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) })
    expect(prevent).toHaveBeenCalled()
    expect(installMode(ANDROID)).toBe('prompt')
    expect(await promptInstall()).toBe('accepted')
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(installMode(ANDROID)).toBe('none') // the offer is single-use
    expect(await promptInstall()).toBe('unavailable')
  })
  it('turns installed after the appinstalled event', () => {
    const w = fakeWindow()
    startInstallCapture(w as unknown as Window)
    w.fire('beforeinstallprompt', { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) })
    w.fire('appinstalled')
    expect(installMode(ANDROID)).toBe('installed')
  })
})

describe('"Not now"', () => {
  it('hides the card for 30 days, then it can return', () => {
    localStorage.removeItem(INSTALL_DISMISS_KEY)
    const t0 = Date.UTC(2026, 11, 6)
    expect(installDismissed(t0)).toBe(false)
    dismissInstall(t0)
    expect(installDismissed(t0 + 86_400_000)).toBe(true)
    expect(installDismissed(t0 + (INSTALL_DISMISS_DAYS + 1) * 86_400_000)).toBe(false)
  })
})

describe('nextTickable (Complete next shortcut)', () => {
  const at = (h: number) => habit({ reminder: `${String(h).padStart(2, '0')}:00` })
  it('picks the next open Done-or-not habit, earliest first', () => {
    const d = dataWith({ habits: [{ ...at(20), id: 'late', order: 0 }, { ...at(9), id: 'early', order: 1 }] })
    expect(nextTickable(d, D.fri, 8)?.habit.id).toBe('early')
  })
  it('skips counts, timers and checklists, which need a real number, time or list', () => {
    const d = dataWith({ habits: [
      habit({ id: 'count', type: 'count', goal: 8, order: 0 }),
      habit({ id: 'timer', type: 'timer', order: 1 }),
      habit({ id: 'list', type: 'checklist', items: [item('a')], order: 2 }),
      habit({ id: 'plain', order: 3 }),
    ] })
    expect(nextTickable(d, D.fri, 10)?.habit.id).toBe('plain')
  })
  it('skips finished, skipped and shielded habits', () => {
    const d = dataWith({
      habits: [habit({ id: 'a', order: 0 }), habit({ id: 'b', order: 1 }), habit({ id: 'c', order: 2 })],
      logs: [{ habitId: 'a', date: D.fri, done: true }, { habitId: 'b', date: D.fri, done: false, skipped: true }],
    })
    expect(nextTickable(d, D.fri, 10)?.habit.id).toBe('c')
  })
  it('returns nothing when everything one-tap is done, or while paused', () => {
    const done = dataWith({ habits: [habit({ id: 'a' })], logs: [{ habitId: 'a', date: D.fri, done: true }] })
    expect(nextTickable(done, D.fri, 10)).toBeUndefined()
    const paused = dataWith({ habits: [habit({ id: 'a' })], settings: { ...dataWith().settings, pause: { from: D.thu } } })
    expect(nextTickable(paused, D.fri, 10)).toBeUndefined()
  })
})

describe('iPhone and iPad browsers', () => {
  const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1'
  const FIREFOX_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/120.0 Mobile/15E148 Safari/605.1.15'
  const EDGE_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/120.0 Version/17.0 Mobile/15E148 Safari/605.1.15'
  const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21A329 Instagram 300.0.0 (iPhone14,5; iOS 17_0)'
  const FACEBOOK = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/430.0]'
  const SAFARI_IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
  beforeEach(() => { resetInstallForTests(); vi.stubGlobal('matchMedia', () => ({ matches: false })) })
  afterEach(() => vi.unstubAllGlobals())

  it('knows Safari on iPhone', () => { expect(iosKind(IPHONE, 0)).toBe('safari') })
  it('knows other iPhone browsers', () => {
    expect(iosKind(CHROME_IOS, 0)).toBe('browser')
    expect(iosKind(FIREFOX_IOS, 0)).toBe('browser')
    expect(iosKind(EDGE_IOS, 0)).toBe('browser')
  })
  it('knows browsers inside other apps', () => {
    expect(iosKind(INSTAGRAM, 0)).toBe('webview')
    expect(iosKind(FACEBOOK, 0)).toBe('webview')
  })
  it('knows an iPad, which reports itself as a Mac with a touch screen', () => {
    expect(iosKind(SAFARI_IPAD, 5)).toBe('safari')
    expect(installMode(SAFARI_IPAD, 5)).toBe('ios')
  })
  it('does not mistake a real Mac or an Android phone for an iPhone', () => {
    expect(iosKind(SAFARI_IPAD, 0)).toBeNull()
    expect(installMode(SAFARI_IPAD, 0)).toBe('none')
    expect(iosKind(ANDROID, 5)).toBeNull()
  })
})
