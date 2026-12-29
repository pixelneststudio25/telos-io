import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { AUTH_KEY, readAccount, writeAccount } from './account'
import type { AccountState, Remote, Row } from './sync'

/** Loaded only when someone opens the Account page or signs out, so it costs nothing at first start. */
let client: SupabaseClient | undefined
export const supabase = (): SupabaseClient =>
  (client ??= createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_ANON_KEY!, { auth: { storageKey: AUTH_KEY } }))

/** Google gets the hash, Supabase gets the original: a stolen token cannot be replayed. */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  return { raw, hashed: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') }
}

/** The picture shrunk to 96 px. Undefined if it is missing or cannot be read; the normal icon is shown then. */
export function shrinkPhoto(url: string | undefined): Promise<string | undefined> {
  if (!url) return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const img = new Image()
    const timer = setTimeout(() => resolve(undefined), 6000)
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    img.onload = () => {
      clearTimeout(timer)
      try {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 96
        canvas.getContext('2d')!.drawImage(img, 0, 0, 96, 96)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      } catch { resolve(undefined) }
    }
    img.onerror = () => { clearTimeout(timer); resolve(undefined) }
    img.src = url
  })
}

async function remember(user: User): Promise<void> {
  const meta = user.user_metadata ?? {}
  const base = { id: user.id, name: String(meta.full_name ?? meta.name ?? ''), email: user.email ?? '' }
  writeAccount(base) // signed in straight away; the photo follows
  // Not awaited: a slow picture must not hold up sign-in. Ignored if the person has signed out meanwhile.
  void shrinkPhoto(meta.avatar_url ?? meta.picture).then((photo) => { if (photo && readAccount()?.id === user.id) writeAccount({ ...base, photo }) })
}

export async function signInWithGoogleToken(token: string, nonce: string): Promise<boolean> {
  const { data, error } = await supabase().auth.signInWithIdToken({ provider: 'google', token, nonce })
  if (error || !data.user) return false
  await remember(data.user)
  return true
}

/** Signs out this device only. Habits stay on the phone. */
export async function signOut(): Promise<void> {
  try { await supabase().auth.signOut({ scope: 'local' }) } catch { /* offline: the local session is removed below */ }
  try { localStorage.removeItem(AUTH_KEY) } catch { /* storage unavailable */ }
  writeAccount(null)
}

export async function accessToken(): Promise<string | null> {
  return (await supabase().auth.getSession()).data.session?.access_token ?? null
}

/**
 * Asks the server whether this sign-in still stands. `gone`: the account was deleted. `ended`: the session is over,
 * which is also what a deleted account looks like once the old token expires. Throws when it cannot tell (offline).
 */
export async function checkAccount(): Promise<AccountState> {
  const { data, error } = await supabase().auth.getUser()
  if (!error && data.user) return 'ok'
  const code = (error as { code?: string } | null)?.code
  if (code === 'user_not_found') return 'gone'
  if (error?.name === 'AuthSessionMissingError' || code === 'session_not_found' || code === 'refresh_token_not_found' || code === 'session_expired') return 'ended'
  throw error ?? new Error('account check')
}

/** Asks the server to delete the signed-in account. */
export async function requestAccountDeletion(): Promise<boolean> {
  const { error } = await supabase().functions.invoke('delete-account', { body: {} })
  return !error
}

/** The `records` table, as the sync engine sees it. Row Level Security limits every call to this person. */
export function supabaseRemote(): Remote {
  return {
    check: checkAccount,
    async pull(cursor) {
      const { data, error } = await supabase().from('records').select('kind,id,data,edited_at,deleted_at,server_seq').gt('server_seq', cursor).order('server_seq').limit(500)
      if (error) throw error
      return data as Row[]
    },
    async push(rows) {
      const { error } = await supabase().from('records').upsert(rows, { onConflict: 'user_id,kind,id' })
      if (error) throw error
    },
    async resetAt() {
      const { data, error } = await supabase().from('sync_state').select('reset_at').maybeSingle()
      if (error) throw error
      return (data?.reset_at as string | null | undefined) ?? null
    },
    async freshStart() {
      const { data, error } = await supabase().rpc('fresh_start')
      if (error) throw error
      return data as string
    },
  }
}
