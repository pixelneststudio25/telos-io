import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { AUTH_KEY, writeAccount } from './account'
import type { Remote, Row } from './sync'

/** Loaded only when someone opens the Account page or signs out, so it costs nothing at first start. */
let client: SupabaseClient | undefined
export const supabase = (): SupabaseClient =>
  (client ??= createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_ANON_KEY!, { auth: { storageKey: AUTH_KEY, flowType: 'pkce' } }))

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
  const photo = await shrinkPhoto(meta.avatar_url ?? meta.picture)
  if (photo) writeAccount({ ...base, photo })
}

export async function signInWithGoogleToken(token: string, nonce: string): Promise<boolean> {
  const { data, error } = await supabase().auth.signInWithIdToken({ provider: 'google', token, nonce })
  if (error || !data.user) return false
  await remember(data.user)
  return true
}

/** Our own button: leaves for Google, and comes back to this page. */
export async function startGoogleRedirect(): Promise<boolean> {
  const { error } = await supabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/` } })
  return !error
}

export async function finishGoogleRedirect(): Promise<boolean> {
  const { data } = await supabase().auth.getSession()
  if (!data.session) return false
  await remember(data.session.user)
  return true
}

/** Signs out this device only. Habits stay on the phone. */
export async function signOut(): Promise<void> {
  try { await supabase().auth.signOut({ scope: 'local' }) } catch { /* offline: the local session is removed below */ }
  try { localStorage.removeItem(AUTH_KEY) } catch { /* storage unavailable */ }
  writeAccount(null)
}

/** The `records` table, as the sync engine sees it. Row Level Security limits every call to this person. */
export function supabaseRemote(): Remote {
  return {
    async pull(cursor) {
      const { data, error } = await supabase().from('records').select('kind,id,data,edited_at,deleted_at,server_seq').gt('server_seq', cursor).order('server_seq').limit(500)
      if (error) throw error
      return data as Row[]
    },
    async push(rows) {
      const { error } = await supabase().from('records').upsert(rows, { onConflict: 'user_id,kind,id' })
      if (error) throw error
    },
  }
}
