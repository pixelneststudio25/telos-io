// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deleteOwnAccount, resolveCaller } from '../supabase/functions/_shared/caller'
import { postToServerDetailed } from '../src/lib/push'
import { startPushSync, type SyncDeps } from '../src/lib/pushSync'
import { startSync, type Remote, type StateStore } from '../src/lib/sync'
import { SYNC_KEY, AUTH_KEY, readAccount, writeAccount } from '../src/lib/account'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, habit } from './helpers'

const auth = { signOut: vi.fn().mockResolvedValue({}), getUser: vi.fn(), getSession: vi.fn() }
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth }) }))
const { deleteAccount } = await import('../src/lib/deleteAccount')
const { signedOutByServer } = await import('../src/lib/endSession')
const { checkAccount } = await import('../src/lib/authClient')

const me = { id: 'me', name: 'Ada', email: 'a@b.c' }
const tokens: Record<string, string> = { 'token-me': 'me', 'token-other': 'other' }
const getUser = async (t: string) => (tokens[t] ? { id: tokens[t] } : null)
const headers = (token?: string) => new Headers({ apikey: 'public', ...(token ? { authorization: `Bearer ${token}` } : {}) })
const wait = (ms = 40) => new Promise((r) => setTimeout(r, ms))

let n = 0
async function makeStore() {
  const data = dataWith({ habits: [habit({ id: 'h1', name: 'Read', reminder: '07:00' })] })
  data.settings = { ...data.settings, remindersOn: true }
  const db = new TelosDB(`safety-${++n}`)
  await replaceAll(db, data, 'clear')
  return new Store(db, data, null, () => {})
}
afterEach(() => { writeAccount(null); localStorage.clear() })

describe('delete-account function', () => {
  const deps = () => ({ getUser, deleteUser: vi.fn().mockResolvedValue(true), remember: vi.fn().mockResolvedValue(undefined) })
  it('deletes only the account the token belongs to', async () => {
    const d = deps()
    expect((await deleteOwnAccount(headers('token-me'), d)).status).toBe(200)
    expect(d.deleteUser.mock.calls).toEqual([['me']])
    expect(d.remember).toHaveBeenCalledWith('me')
  })
  it('refuses no token, the public key and a bad token', async () => {
    for (const t of [undefined, 'public', 'forged']) {
      const d = deps()
      expect((await deleteOwnAccount(headers(t), d)).status).toBe(401)
      expect(d.deleteUser).not.toHaveBeenCalled()
    }
  })
  it('does not list an account it failed to delete', async () => {
    const d = { ...deps(), deleteUser: vi.fn().mockResolvedValue(false) }
    expect((await deleteOwnAccount(headers('token-me'), d)).status).toBe(500)
    expect(d.remember).not.toHaveBeenCalled()
  })
  it('tells signed out, signed in and invalid apart', async () => {
    expect(await resolveCaller(headers('public'), getUser)).toEqual({ kind: 'anonymous' })
    expect(await resolveCaller(headers('token-other'), getUser)).toEqual({ kind: 'user', id: 'other' })
    expect(await resolveCaller(headers('old'), getUser)).toEqual({ kind: 'invalid' })
  })
})

describe('reminders and the account', () => {
  const cfg = { url: 'https://x.test', anon: 'public', vapid: 'v' }
  const fetcher = () => vi.fn().mockResolvedValue(new Response('{}'))
  const sent = (f: ReturnType<typeof fetcher>) => f.mock.calls[0][1].headers.Authorization
  it('saves with the person’s token when signed in, the public key when not', async () => {
    const f = fetcher()
    await postToServerDetailed({ subscription: {} }, cfg, f, async () => 'token-me')
    expect(sent(f)).toBe('Bearer token-me')
    const g = fetcher()
    await postToServerDetailed({ subscription: {} }, cfg, g, async () => null)
    expect(sent(g)).toBe('Bearer public')
  })
  it('waits, instead of unlinking the phone, when signed in without a token', async () => {
    const f = fetcher()
    expect((await postToServerDetailed({ subscription: {} }, cfg, f, async () => undefined)).ok).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })
  it('sends the schedule again on sign-in and on sign-out', async () => {
    const store = await makeStore()
    const post = vi.fn().mockResolvedValue(true)
    const deps: SyncDeps = { permission: () => 'granted', subscribe: async () => ({ endpoint: 'e', toJSON: () => ({ keys: {} }) }) as unknown as PushSubscription, post, now: () => 0 }
    const stop = startPushSync(store, deps, 1)
    await wait()
    writeAccount(me); await wait()
    writeAccount(null); await wait()
    stop()
    expect(post).toHaveBeenCalledTimes(3)
  })
})

describe('a device whose account is gone', () => {
  const states: StateStore = { load: async () => undefined, begin: () => {}, save: async () => {} }
  it.each(['gone', 'ended'] as const)('reads and uploads nothing (%s)', async (why) => {
    const store = await makeStore()
    const remote: Remote = { check: async () => why, pull: vi.fn(), push: vi.fn() }
    const out = vi.fn()
    const stop = startSync(store, 'me', remote, states, 1, out)
    await wait(300)
    store.updateSettings({ name: 'later' }); await wait()
    stop()
    expect(out.mock.calls).toEqual([[why]])
    expect(remote.pull).not.toHaveBeenCalled()
    expect(remote.push).not.toHaveBeenCalled()
  })
  it('signs out, keeps the habits and turns reminders off', async () => {
    const store = await makeStore()
    writeAccount(me); localStorage.setItem(AUTH_KEY, 'x'); localStorage.setItem(SYNC_KEY, '1')
    await signedOutByServer(store, 'gone')
    expect(readAccount()).toBeNull()
    expect(localStorage.getItem(AUTH_KEY)).toBeNull()
    expect(localStorage.getItem(SYNC_KEY)).toBeNull()
    expect(store.getSnapshot().data.habits).toHaveLength(1)
    expect(store.getSnapshot().data.settings.remindersOn).toBe(false)
  })
  it('tells deleted, ended and unreachable apart', async () => {
    auth.getUser.mockResolvedValueOnce({ data: { user: { id: 'me' } }, error: null })
    expect(await checkAccount()).toBe('ok')
    auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { code: 'user_not_found' } })
    expect(await checkAccount()).toBe('gone')
    auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { name: 'AuthSessionMissingError' } })
    expect(await checkAccount()).toBe('ended')
    auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { name: 'AuthRetryableFetchError' } })
    await expect(checkAccount()).rejects.toBeTruthy()
  })
})

describe('Delete account on this device', () => {
  const signedIn = async () => { const s = await makeStore(); writeAccount(me); localStorage.setItem(SYNC_KEY, '1'); return s }
  it('signs out after the server deletes, keeping the data', async () => {
    const store = await signedIn()
    expect(await deleteAccount(store, async () => true)).toBe('deleted')
    expect(readAccount()).toBeNull()
    expect(localStorage.getItem(SYNC_KEY)).toBeNull()
    expect(store.getSnapshot().data.habits).toHaveLength(1)
  })
  it('changes nothing when the server says no', async () => {
    const store = await signedIn()
    expect(await deleteAccount(store, async () => false, async () => 'ok')).toBe('failed')
    expect(readAccount()).toEqual(me)
    expect(store.getSnapshot().data.settings.remindersOn).toBe(true)
  })
  it('finishes when the answer was lost but the account is gone', async () => {
    const store = await signedIn()
    expect(await deleteAccount(store, async () => { throw new Error('lost') }, async () => 'gone')).toBe('deleted')
  })
})
