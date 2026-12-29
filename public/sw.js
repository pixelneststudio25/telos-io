/* Telos service worker: keeps the app for offline use, and handles push. */
const PATTERNS = { habit: [200, 80, 200], summary: [120, 60, 120, 60, 120], recap: [80, 40, 80, 40, 220], timer: [300, 120, 300], test: [200, 80, 200, 80, 300] }
// Stamped at build time by scripts/precache.mjs. In development the list is empty and nothing is cached.
const BUILD = { version: 'dev', files: [] }
const PREFIX = 'telos-shell-'
const CACHE = PREFIX + BUILD.version
const RUNTIME = /^\/(assets|icons)\//

self.addEventListener('install', (event) => {
  if (!BUILD.files.length) { self.skipWaiting(); return }
  event.waitUntil((async () => {
    // The very first caching worker has no stale app to protect, so it takes over at once.
    // Later versions wait for the person to tap "Refresh" (see the update banner).
    const first = !(await caches.keys()).some((k) => k.startsWith(PREFIX))
    const cache = await caches.open(CACHE)
    await cache.addAll(BUILD.files)
    if (first) self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k)
  await self.clients.claim()
})()))

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'skip-waiting') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !BUILD.files.length) return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname === '/sw.js') return
  if (url.pathname === '/install' || (url.pathname.endsWith('.html') && url.pathname !== '/index.html')) return // real pages (privacy, terms), not the app
  if (req.mode === 'navigate') { event.respondWith(shell(req)); return }
  if (url.pathname.startsWith('/cards/')) { event.respondWith(assetFirst(req, 'telos-cards-v1')); return }
  if (RUNTIME.test(url.pathname) || BUILD.files.includes(url.pathname)) event.respondWith(assetFirst(req))
})

/** Every page is the same app, so any address (including /?add=1) opens the saved copy. Network only if nothing is saved. */
async function shell(req) {
  const hit = await caches.match('/', { cacheName: CACHE })
  return hit || fetch(req)
}

// Card pictures are not precached: each is kept after its first use, across app updates.
async function assetFirst(req, name = CACHE) {
  const cache = await caches.open(name)
  const hit = await cache.match(req, { ignoreVary: true }) // same file whatever headers the server varies on
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok && res.type === 'basic') await cache.put(req, res.clone())
  return res
}

self.addEventListener('push', (event) => {
  let p = null
  try { p = event.data ? event.data.json() : null } catch (e) { p = null }
  if (!p || typeof p.title !== 'string') p = { kind: 'summary', title: 'Telos', body: 'Open Telos to see your day.', tag: 'telos' }
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const visible = list.find((c) => c.visibilityState === 'visible')
    if (visible && p.kind !== 'test') { // The app is open: let the page play its own haptic instead of a banner. A test always shows.
      visible.postMessage({ type: 'telos-push', kind: p.kind })
      return
    }
    const options = {
      body: p.body, tag: p.tag, renotify: false, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png',
      vibrate: PATTERNS[p.kind] || PATTERNS.habit, data: { habitId: p.habitId, kind: p.kind },
    }
    if (p.canDone && p.habitId) options.actions = [{ action: 'done', title: 'Mark done' }]
    await self.registration.showNotification(p.title, options)
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const markDone = event.action === 'done' && data.habitId
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const client = list[0]
    if (client) {
      if (markDone) client.postMessage({ type: 'telos-done', habitId: data.habitId })
      return client.focus()
    }
    return self.clients.openWindow(markDone ? '/?done=' + encodeURIComponent(data.habitId) : '/')
  })())
})
