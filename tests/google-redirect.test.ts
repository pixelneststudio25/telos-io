// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const signIn = vi.hoisted(() => vi.fn(async () => true))
vi.mock('../src/lib/authClient', () => ({ makeNonce: async () => ({ raw: 'r', hashed: 'h' }), signInWithGoogleToken: signIn }))
import { finishGoogle } from '../src/lib/googleRedirect'
import { OAUTH_KEY, readPending } from '../src/lib/googlePending'

const leave = (at = Date.now()) => localStorage.setItem(OAUTH_KEY, JSON.stringify({ state: 's', nonce: 'r', from: 'account', at }))
const settle = () => new Promise((r) => setTimeout(r, 5))

describe('coming back from Google', () => {
  beforeEach(async () => { await settle(); signIn.mockClear(); localStorage.clear(); history.replaceState(null, '', '/') })
  it('signs in once, even when two places ask, and clears the address', async () => {
    leave(); history.replaceState(null, '', '/#state=s&id_token=t')
    expect(await Promise.all([finishGoogle(), finishGoogle()])).toEqual([true, true])
    expect(signIn).toHaveBeenCalledTimes(1)
    expect(location.hash).toBe('')
    expect(readPending()).toBeNull()
  })
  it('is quiet when the person cancels', async () => {
    leave(); history.replaceState(null, '', '/#error=access_denied&state=s')
    expect(await finishGoogle()).toBeNull()
  })
  it('refuses a wrong state or an old attempt', async () => {
    leave(); history.replaceState(null, '', '/#state=x&id_token=t')
    expect(await finishGoogle()).toBe(false)
    await settle(); leave(0); history.replaceState(null, '', '/#state=s&id_token=t')
    expect(await finishGoogle()).toBe(false)
    expect(signIn).not.toHaveBeenCalled()
  })
})
