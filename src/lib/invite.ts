/** An invite link's code, kept on the device so it survives setup and the trip to Google. */
const KEY = 'telos.join'
const clean = (raw: string) => raw.trim().toUpperCase()
export const isCode = (raw: string) => /^[A-HJ-NP-Z2-9]{8}$/.test(clean(raw))
export const inviteLink = (code: string, theme = 1) => `https://telos.pixelnestdev.com/join/${code}/${theme}`

/** Takes /join/CODE or ?join=CODE out of the address and remembers it. */
export function captureInvite(): void {
  try {
    const url = new URL(location.href)
    const path = /^\/join\/([^/]+)/.exec(url.pathname)
    const code = path?.[1] ?? url.searchParams.get('join')
    if (code === null) return
    if (isCode(code)) localStorage.setItem(KEY, clean(code))
    url.searchParams.delete('join')
    if (path) url.pathname = '/'
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  } catch { /* storage or address unavailable */ }
}
export const JOIN_INVITE = 'telos:join'

/** An invite link handed to the Android app. Returns false for any other address. */
export function receiveInvite(address: string): boolean {
  try {
    const url = new URL(address)
    const code = url.host === 'telos.pixelnestdev.com' ? /^\/join\/([^/]+)/.exec(url.pathname)?.[1] : undefined
    if (!code || !isCode(code)) return false
    localStorage.setItem(KEY, clean(code))
    return true
  } catch { return false }
}
export function readInvite(): string | null {
  try { const c = localStorage.getItem(KEY); return c && isCode(c) ? c : null } catch { return null }
}
export function clearInvite(): void { try { localStorage.removeItem(KEY) } catch { /* nothing to clear */ } }

export const OPEN_LEAGUES = 'telos:leagues'
export const openLeagues = () => window.dispatchEvent(new Event(OPEN_LEAGUES))
