// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ensureSubscription } from '../src/lib/push'
import { lastSync, readPushStatus, recordSync, sendTestNotification } from '../src/lib/pushDiagnostics'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith } from './helpers'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); localStorage.clear() })
beforeEach(() => localStorage.clear())

const VAPID = 'AQID' // base64url for bytes [1, 2, 3]
const buf = (...n: number[]) => new Uint8Array(n).buffer

function fakeBrowser(existingKey: ArrayBuffer | null | 'none') {
  const unsubscribe = vi.fn(async () => true)
  const created = { endpoint: 'https://fcm.googleapis.com/fcm/send/new', toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/new', keys: { p256dh: 'p', auth: 'a' } }), options: { applicationServerKey: buf(1, 2, 3) } }
  const existing = existingKey === 'none' ? null : { endpoint: 'https://fcm.googleapis.com/fcm/send/old', unsubscribe, options: { applicationServerKey: existingKey }, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/old', keys: { p256dh: 'p', auth: 'a' } }) }
  const subscribe = vi.fn(async () => created)
  const reg = { pushManager: { getSubscription: async () => existing, subscribe } }
  vi.stubGlobal('navigator', { serviceWorker: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg } })
  vi.stubGlobal('PushManager', function () {})
  return { unsubscribe, subscribe, existing, created }
}

describe('ensureSubscription', () => {
  it('reuses a subscription made with the current key', async () => {
    const b = fakeBrowser(buf(1, 2, 3))
    expect(await ensureSubscription(VAPID)).toBe(b.existing)
    expect(b.subscribe).not.toHaveBeenCalled()
  })
  it('replaces a subscription made with a different key', async () => {
    const b = fakeBrowser(buf(9, 9, 9))
    expect(await ensureSubscription(VAPID)).toBe(b.created)
    expect(b.unsubscribe).toHaveBeenCalledOnce()
    expect(b.subscribe).toHaveBeenCalledOnce()
  })
  it('keeps a subscription whose key the browser does not expose', async () => {
    const b = fakeBrowser(null)
    expect(await ensureSubscription(VAPID)).toBe(b.existing)
  })
  it('creates one when there is none, and returns null without a key', async () => {
    const b = fakeBrowser('none')
    expect(await ensureSubscription(VAPID)).toBe(b.created)
    expect(await ensureSubscription('')).toBeNull()
  })
})

describe('sync record and status', () => {
  it('remembers the last sync result, success or failure', () => {
    expect(lastSync()).toBeNull()
    recordSync({ ok: false, status: 500, error: 'db', code: '42501' }, 1000)
    expect(lastSync()).toEqual({ at: 1000, ok: false, error: 'db', code: '42501' })
    recordSync({ ok: true, status: 200 }, 2000)
    expect(lastSync()).toEqual({ at: 2000, ok: true })
  })
  it('reads permission, configuration and registration', async () => {
    fakeBrowser(buf(1, 2, 3))
    vi.stubGlobal('Notification', { permission: 'granted' })
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'k'); vi.stubEnv('VITE_VAPID_PUBLIC_KEY', VAPID)
    expect(await readPushStatus()).toMatchObject({ permission: 'granted', configured: true, subscribed: true, last: null })
  })
})

describe('sendTestNotification', () => {
  let n = 0
  async function store() {
    const db = new TelosDB(`push-diag-${n++}`)
    const data = dataWith({})
    await replaceAll(db, data)
    return new Store(db, data)
  }
  const configure = () => { vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'k'); vi.stubEnv('VITE_VAPID_PUBLIC_KEY', VAPID) }
  const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })

  it('explains each way it can fail before reaching the server', async () => {
    const s = await store()
    // Start from a build with no push settings, whatever the machine running the tests has set.
    vi.stubEnv('VITE_SUPABASE_URL', ''); vi.stubEnv('VITE_SUPABASE_ANON_KEY', ''); vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '')
    expect(await sendTestNotification(s)).toEqual({ ok: false, reason: 'not_configured' })
    configure()
    vi.stubGlobal('Notification', { permission: 'default' })
    expect(await sendTestNotification(s)).toEqual({ ok: false, reason: 'no_permission' })
  })

  it('registers the phone, then asks the server for one test', async () => {
    const s = await store()
    configure(); fakeBrowser(buf(1, 2, 3)); vi.stubGlobal('Notification', { permission: 'granted' })
    const calls: Record<string, unknown>[] = []
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { calls.push(JSON.parse(String(init.body))); return reply(200, { ok: true }) }))
    expect(await sendTestNotification(s)).toEqual({ ok: true })
    expect(calls).toHaveLength(2)
    expect(calls[0]).toHaveProperty('subscription')
    expect(calls[1]).toEqual({ action: 'test', endpoint: 'https://fcm.googleapis.com/fcm/send/old' })
    expect(lastSync()?.ok).toBe(true)
  })

  it('reports a database error with its code when the phone cannot be saved', async () => {
    const s = await store()
    configure(); fakeBrowser(buf(1, 2, 3)); vi.stubGlobal('Notification', { permission: 'granted' })
    vi.stubGlobal('fetch', vi.fn(async () => reply(500, { error: 'db', code: '42501' })))
    expect(await sendTestNotification(s)).toEqual({ ok: false, reason: 'register_failed', detail: 'HTTP 500 · db · 42501' })
    expect(lastSync()).toMatchObject({ ok: false, error: 'db', code: '42501' })
  })

  it('reports a blocked request (JWT check) and a failed delivery', async () => {
    const s = await store()
    configure(); fakeBrowser(buf(1, 2, 3)); vi.stubGlobal('Notification', { permission: 'granted' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Invalid JWT', { status: 401 })))
    expect(await sendTestNotification(s)).toMatchObject({ ok: false, reason: 'register_failed', detail: 'HTTP 401 · unauthorized' })
    let call = 0
    vi.stubGlobal('fetch', vi.fn(async () => (++call === 1 ? reply(200, { ok: true }) : reply(502, { error: 'send_failed', status: 403 }))))
    expect(await sendTestNotification(s)).toMatchObject({ ok: false, reason: 'send_failed' })
  })

  it('says so when there is no connection', async () => {
    const s = await store()
    configure(); fakeBrowser(buf(1, 2, 3)); vi.stubGlobal('Notification', { permission: 'granted' })
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    expect(await sendTestNotification(s)).toEqual({ ok: false, reason: 'network' })
  })
})
