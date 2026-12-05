/* Telos service worker. Push only: no caching, no offline logic. */
const PATTERNS = { habit: [200, 80, 200], summary: [120, 60, 120, 60, 120], recap: [80, 40, 80, 40, 220], timer: [300, 120, 300] }

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let p = null
  try { p = event.data ? event.data.json() : null } catch (e) { p = null }
  if (!p || typeof p.title !== 'string') p = { kind: 'summary', title: 'Telos', body: 'Open Telos to see your day.', tag: 'telos' }
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const visible = list.find((c) => c.visibilityState === 'visible')
    if (visible) { // The app is open: let the page play its own haptic instead of a banner.
      visible.postMessage({ type: 'telos-push', kind: p.kind })
      return
    }
    const options = {
      body: p.body, tag: p.tag, renotify: false, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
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
