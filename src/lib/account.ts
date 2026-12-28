import { isNative } from './native'
import { useSyncExternalStore } from 'react'

/** Who is signed in, as this device remembers it. Small and always loaded, so the tab bar can show the photo offline. */
export interface Account { id: string; name: string; email: string; /** 96 px data URL, stored so it never calls Google again. */ photo?: string }

export const ACCOUNT_KEY = 'telos.account'
export const AUTH_KEY = 'telos.auth' // the Supabase session
export const SYNC_KEY = 'telos.sync' // present while this phone's sync record is valid

const listeners = new Set<() => void>()
let cacheRaw: string | null = null
let cache: Account | null = null

export function readAccount(): Account | null {
  let raw: string | null = null
  try { raw = localStorage.getItem(ACCOUNT_KEY) } catch { /* storage unavailable */ }
  if (raw !== cacheRaw) {
    cacheRaw = raw
    try { cache = raw ? (JSON.parse(raw) as Account) : null } catch { cache = null }
  }
  return cache
}

export function writeAccount(account: Account | null): void {
  try {
    if (account) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account))
    else localStorage.removeItem(ACCOUNT_KEY)
  } catch { /* storage unavailable */ }
  listeners.forEach((l) => l())
}

export const subscribeAccount = (l: () => void) => {
  listeners.add(l)
  if (typeof window !== 'undefined') window.addEventListener('storage', l)
  return () => { listeners.delete(l); if (typeof window !== 'undefined') window.removeEventListener('storage', l) }
}
export const useAccount = (): Account | null => useSyncExternalStore(subscribeAccount, readAccount, () => null)

export const signInConfigured = (): boolean =>
  Boolean(!isNative() && import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY && import.meta.env.VITE_GOOGLE_CLIENT_ID)

/** Why this device was signed out by itself, to show on the Account page. Kept until the app closes. */
let signedOutNotice = ''
export const setSignedOutNotice = (text: string) => { signedOutNotice = text; listeners.forEach((l) => l()) }
export const useSignedOutNotice = (): string => useSyncExternalStore(subscribeAccount, () => signedOutNotice, () => '')
