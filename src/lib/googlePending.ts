/** A sign-in that has left for Google and not been finished. Small, so it can be read at first start. */
export const OAUTH_KEY = 'telos.oauth'
const LIFETIME = 10 * 60_000

export interface Pending { state: string; nonce: string; from: 'welcome' | 'account'; at: number }

export function readPending(): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(OAUTH_KEY) ?? 'null') as Pending | null
    return p && Date.now() - p.at < LIFETIME ? p : null
  } catch { return null }
}
