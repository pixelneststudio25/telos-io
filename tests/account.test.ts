// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'

const auth = { signInWithIdToken: vi.fn(), signOut: vi.fn() }
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth }) }))

import { AUTH_KEY, readAccount, writeAccount } from '../src/lib/account'
import { makeNonce, signInWithGoogleToken, signOut } from '../src/lib/authClient'

describe('Google sign-in', () => {
  it('sends Google the hash of the nonce and keeps the original for Supabase', async () => {
    const { raw, hashed } = await makeNonce()
    expect(hashed).toMatch(/^[0-9a-f]{64}$/)
    expect(hashed).not.toBe(raw)
  })
  it('remembers who signed in, and a refused token changes nothing', async () => {
    writeAccount(null)
    auth.signInWithIdToken.mockResolvedValueOnce({ data: { user: null }, error: new Error('no') })
    expect(await signInWithGoogleToken('t', 'n')).toBe(false)
    expect(readAccount()).toBeNull()
    auth.signInWithIdToken.mockResolvedValueOnce({ data: { user: { id: 'u1', email: 'a@b.c', user_metadata: { full_name: 'Ada' } } }, error: null })
    expect(await signInWithGoogleToken('t', 'n')).toBe(true)
    expect(readAccount()).toEqual({ id: 'u1', name: 'Ada', email: 'a@b.c' })
  })
  it('signs out even when the network is down', async () => {
    localStorage.setItem(AUTH_KEY, 'x')
    writeAccount({ id: 'u1', name: 'Ada', email: 'a@b.c' })
    auth.signOut.mockRejectedValueOnce(new Error('offline'))
    await signOut()
    expect(readAccount()).toBeNull()
    expect(localStorage.getItem(AUTH_KEY)).toBeNull()
  })
})
