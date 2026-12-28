import { makeNonce, signInWithGoogleToken } from './authClient'
import { isNative } from './native'
import { OAUTH_KEY, readPending, type Pending } from './googlePending'

/** Google comes straight back to our own domain with an ID token, so its screen never names Supabase. */
export async function startGoogle(from: Pending['from']): Promise<void | 'cancelled'> {
  if (isNative()) return startNative(from)
  const nonce = await makeNonce()
  const state = crypto.randomUUID()
  // localStorage, not sessionStorage: an installed app can come back from Google in a new browsing session.
  localStorage.setItem(OAUTH_KEY, JSON.stringify({ state, nonce: nonce.raw, from, at: Date.now() } satisfies Pending))
  const q = new URLSearchParams({ client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID!, redirect_uri: `${location.origin}/`, response_type: 'id_token', scope: 'openid email profile', nonce: nonce.hashed, state, prompt: 'select_account' })
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${q}`)
}

/** Android shows its own account picker. The token then goes through the same finishing steps as on the web. */
async function startNative(from: Pending['from']): Promise<void | 'cancelled'> {
  const { SocialLogin } = await import('@capgo/capacitor-social-login')
  const nonce = await makeNonce()
  const state = crypto.randomUUID()
  await SocialLogin.initialize({ google: { webClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID! } })
  let token: string | null | undefined
  try {
    const { result } = await SocialLogin.login({ provider: 'google', options: { nonce: nonce.hashed, style: 'standard', filterByAuthorizedAccounts: false, autoSelectEnabled: false } })
    token = 'idToken' in result ? result.idToken : null
  } catch (e) {
    if (/cancel/i.test(String((e as Error)?.message))) return 'cancelled'
    throw e
  }
  if (!token) throw new Error('Google sent no token')
  localStorage.setItem(OAUTH_KEY, JSON.stringify({ state, nonce: nonce.raw, from, at: Date.now() } satisfies Pending))
  history.replaceState(history.state, '', `${location.pathname}#${new URLSearchParams({ id_token: token, state })}`)
  location.reload()
}

let running: Promise<boolean | null> | null = null

/** null: nothing to finish, or the person cancelled. Callers at the same moment share one attempt. */
export function finishGoogle(): Promise<boolean | null> {
  running ??= finish().finally(() => { setTimeout(() => { running = null }, 0) })
  return running
}

async function finish(): Promise<boolean | null> {
  const saved = readPending()
  const back = new URLSearchParams(location.hash.slice(1))
  try { localStorage.removeItem(OAUTH_KEY) } catch { /* storage unavailable */ }
  const token = back.get('id_token')
  const error = back.get('error')
  if (!token && !error) return null
  history.replaceState(history.state, '', location.pathname)
  if (error === 'access_denied') return null
  if (!saved || !token || back.get('state') !== saved.state) return false
  return signInWithGoogleToken(token, saved.nonce)
}
