import { describe, expect, it, vi } from 'vitest'
import swRaw from '../public/sw.js?raw'

type Handler = (e: Record<string, unknown>) => void
const basic = (body: string) => { const r = new Response(body); Object.defineProperty(r, 'type', { value: 'basic' }); return r }

/** Runs the real public/sw.js against a small fake of the worker environment. */
function boot(opts: { files?: string[]; version?: string; existing?: string[]; fetchImpl?: (r: unknown) => Promise<Response> } = {}) {
  const files = opts.files ?? ['/', '/assets/app.js', '/icons/icon-192.png']
  const src = swRaw.replace(/^const BUILD = .*$/m, 'const BUILD = ' + JSON.stringify({ version: opts.version ?? 'v1', files }))
  const handlers: Record<string, Handler> = {}
  const stores = new Map<string, Map<string, Response>>((opts.existing ?? []).map((n) => [n, new Map()]))
  const path = (r: unknown) => new URL(typeof r === 'string' ? r : (r as { url: string }).url, 'https://telos.test').pathname
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
    open: async (n: string) => {
      if (!stores.has(n)) stores.set(n, new Map())
      const s = stores.get(n)!
      return {
        addAll: async (fs: string[]) => { for (const f of fs) s.set(f, new Response('file:' + f)) },
        match: async (r: unknown) => s.get(path(r))?.clone(),
        put: async (r: unknown, res: Response) => { s.set(path(r), res) },
      }
    },
    match: async (r: unknown, o?: { cacheName?: string }) => stores.get(o?.cacheName ?? '')?.get(path(r))?.clone(),
  }
  const fetchFn = vi.fn(opts.fetchImpl ?? (async (r: unknown) => basic('net:' + (r as { url: string }).url)))
  const self = {
    location: { origin: 'https://telos.test' },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => {}), matchAll: async () => [] },
    registration: { showNotification: async () => {} },
    addEventListener: (t: string, h: Handler) => { handlers[t] = h },
  }
  new Function('self', 'caches', 'fetch', src)(self, caches, fetchFn)
  const run = async (type: string, extra: Record<string, unknown> = {}) => {
    let p: Promise<unknown> = Promise.resolve()
    handlers[type]({ waitUntil: (x: Promise<unknown>) => { p = x }, ...extra })
    await p
  }
  const request = (url: string, o: { method?: string; mode?: string } = {}) => {
    let answer: Promise<Response> | undefined
    handlers.fetch({ request: { url: 'https://telos.test' + url, method: o.method ?? 'GET', mode: o.mode ?? 'cors' }, respondWith: (p: Promise<Response>) => { answer = p } })
    return answer
  }
  return { self, stores, fetchFn, run, request, handlers }
}

describe('service worker', () => {
  it('first install saves the app and takes over at once', async () => {
    const w = boot()
    await w.run('install')
    expect([...w.stores.get('telos-shell-v1')!.keys()]).toEqual(['/', '/assets/app.js', '/icons/icon-192.png'])
    expect(w.self.skipWaiting).toHaveBeenCalled()
  })

  it('a later version waits for the person to tap Refresh', async () => {
    const w = boot({ version: 'v2', existing: ['telos-shell-v1'] })
    await w.run('install')
    expect(w.self.skipWaiting).not.toHaveBeenCalled()
    await w.run('message', { data: { type: 'skip-waiting' } }).catch(() => {})
    expect(w.self.skipWaiting).toHaveBeenCalledTimes(1)
  })

  it('activating removes old copies, keeps its own and other caches, and claims pages', async () => {
    const w = boot({ version: 'v2', existing: ['telos-shell-v1', 'telos-shell-v2', 'other'] })
    await w.run('activate')
    expect([...w.stores.keys()].sort()).toEqual(['other', 'telos-shell-v2'])
    expect(w.self.clients.claim).toHaveBeenCalled()
  })

  it('opens any page offline from the saved copy, including the Add shortcut address', async () => {
    const w = boot({ fetchImpl: async () => { throw new Error('offline') } })
    await w.run('install')
    for (const url of ['/', '/?add=1', '/anything']) {
      const res = await w.request(url, { mode: 'navigate' })!
      expect(await res.text()).toBe('file:/')
    }
    expect(w.fetchFn).not.toHaveBeenCalled()
  })

  it('serves saved files without the network, and saves new ones from the app folders', async () => {
    const w = boot()
    await w.run('install')
    expect(await (await w.request('/assets/app.js')!).text()).toBe('file:/assets/app.js')
    expect(w.fetchFn).not.toHaveBeenCalled()
    const later = await w.request('/assets/late-font.woff2')!
    expect(await later.text()).toBe('net:https://telos.test/assets/late-font.woff2')
    w.fetchFn.mockImplementation(async () => { throw new Error('offline') })
    expect(await (await w.request('/assets/late-font.woff2')!).text()).toBe('net:https://telos.test/assets/late-font.woff2')
  })

  it('leaves other traffic alone: other sites, non-GET, the worker file, unknown paths', async () => {
    const w = boot()
    await w.run('install')
    let called = 0
    const send = (request: Record<string, unknown>) => w.handlers.fetch({ request, respondWith: () => { called++ } })
    send({ url: 'https://abc.supabase.co/functions/v1/push-sync', method: 'GET', mode: 'cors' })
    send({ url: 'https://telos.test/assets/app.js', method: 'POST', mode: 'cors' })
    send({ url: 'https://telos.test/sw.js', method: 'GET', mode: 'cors' })
    send({ url: 'https://telos.test/api/other', method: 'GET', mode: 'cors' })
    expect(called).toBe(0)
  })

  it('in development (no file list) caches and intercepts nothing', async () => {
    const w = boot({ files: [] })
    await w.run('install')
    expect(w.stores.size).toBe(0)
    expect(w.self.skipWaiting).toHaveBeenCalled()
    expect(w.request('/', { mode: 'navigate' })).toBeUndefined()
  })
})

describe('service worker push', () => {
  const payload = (p: Record<string, unknown>) => ({ data: { json: () => p } })
  const shown = (w: ReturnType<typeof boot>) => { const fn = vi.fn(async () => {}); w.self.registration.showNotification = fn as never; return fn }
  const withWindow = (w: ReturnType<typeof boot>, visible: boolean) => {
    const postMessage = vi.fn()
    w.self.clients.matchAll = (async () => [{ visibilityState: visible ? 'visible' : 'hidden', postMessage }]) as never
    return postMessage
  }

  it('shows the Telos mark as a monochrome badge and the colour logo as the icon', async () => {
    const w = boot(); const show = shown(w); withWindow(w, false)
    await w.run('push', payload({ kind: 'habit', title: 'Read', body: 'Time for this one.', tag: 'habit-a' }))
    expect(show).toHaveBeenCalledWith('Read', expect.objectContaining({ icon: '/icons/icon-192.png', badge: '/icons/badge-96.png' }))
  })

  it('holds back the banner while the app is open, but a test notification always shows', async () => {
    const w = boot(); const show = shown(w); const post = withWindow(w, true)
    await w.run('push', payload({ kind: 'habit', title: 'Read', body: 'b', tag: 'habit-a' }))
    expect(show).not.toHaveBeenCalled()
    expect(post).toHaveBeenCalledWith({ type: 'telos-push', kind: 'habit' })
    await w.run('push', payload({ kind: 'test', title: 'Telos test', body: 'Notifications are working on this phone.', tag: 'test' }))
    expect(show).toHaveBeenCalledWith('Telos test', expect.objectContaining({ vibrate: [200, 80, 200, 80, 300] }))
  })
})
