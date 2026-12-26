import { makeNonce, signInWithGoogleToken } from './authClient'

const KEY = 'telos.oauth'

/** Google comes straight back to our own domain with an ID token, so its screen never names Supabase. */
export async function startGoogle(): Promise<void> {
  const nonce = await makeNonce()
  const state = crypto.randomUUID()
  sessionStorage.setItem(KEY, JSON.stringify({ state, nonce: nonce.raw }))
  const q = new URLSearchParams({ client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID!, redirect_uri: `${location.origin}/`, response_type: 'id_token', scope: 'openid email profile', nonce: nonce.hashed, state, prompt: 'select_account' })
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${q}`)
}

/** null: we did not just come back from Google. */
export async function finishGoogle(): Promise<boolean | null> {
  const saved = sessionStorage.getItem(KEY)
  if (!saved) return null
  sessionStorage.removeItem(KEY)
  const back = new URLSearchParams(location.hash.slice(1))
  if (!location.hash) return null
  history.replaceState(history.state, '', location.pathname)
  const { state, nonce } = JSON.parse(saved) as { state: string; nonce: string }
  const token = back.get('id_token')
  if (!token || back.get('state') !== state) return false
  return signInWithGoogleToken(token, nonce)
}
