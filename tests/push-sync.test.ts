import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildPushSnapshot } from '../src/lib/push'
import { startPushSync, type SyncDeps } from '../src/lib/pushSync'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, habit } from './helpers'

const NOW = new Date('2026-12-07T09:00:00').getTime() // a Monday

describe('buildPushSnapshot', () => {
  const data = dataWith({
    habits: [habit({ id: 'a', name: 'Read', reminder: '07:00', createdAt: '2026-11-01' }), habit({ id: 'b', name: 'No reminder', order: 1 }), habit({ id: 'c', name: 'Old', reminder: '08:00', archivedAt: '2026-11-20', order: 2 }), habit({ id: 'd', name: 'Count', type: 'count', reminder: '09:00', order: 3 })],
    logs: [{ habitId: 'a', date: '2026-12-07', done: true }],
    settings: { ...dataWith().settings, summaryTime: '21:00', recapDay: 5 },
  })
  it('carries only habits with a reminder that are not archived, with their days and whether Mark done applies', () => {
    const { prefs } = buildPushSnapshot(data, null, NOW)
    expect(prefs.habits.map((h) => h.id)).toEqual(['a', 'd'])
    expect(prefs.habits[0]).toMatchObject({ name: 'Read', time: '07:00', canDone: true })
    expect(prefs.habits[1].canDone).toBe(false)
    expect(prefs.habits[0].days).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(prefs).toMatchObject({ summaryTime: '21:00', recapDay: 5 })
  })
  it('reports today’s done habits and the open count', () => {
    const { prefs } = buildPushSnapshot(data, null, NOW)
    expect(prefs.today.date).toBe('2026-12-07')
    expect(prefs.today.doneIds).toEqual(['a'])
    expect(prefs.today.openCount).toBe(2) // 'No reminder' and 'Count' are open; Read is done; Old is archived
  })
  it('leaves names out entirely when hide names is on', () => {
    const hidden = { ...data, settings: { ...data.settings, hideNames: true } }
    const snap = buildPushSnapshot(hidden, null, NOW)
    const text = JSON.stringify(snap)
    expect(text).not.toContain('"name"')
    for (const n of ['Read', 'No reminder', 'Old']) expect(text).not.toContain(n)
  })
  it('does not send habits on days Pause covers', () => {
    const paused = { ...data, settings: { ...data.settings, pause: { from: '2026-12-08', to: '2026-12-09' } } }
    expect(buildPushSnapshot(paused, null, NOW).prefs.habits[0].days).not.toContain(2)
    expect(buildPushSnapshot(paused, null, NOW).prefs.habits[0].days).not.toContain(3)
  })
  it('adds a timer end only when the timer alert is on', () => {
    const timed = dataWith({ habits: [habit({ id: 't', name: 'Focus', type: 'timer', minutes: 10 })], settings: { ...dataWith().settings, timerAlert: true } })
    const timer = { habitId: 't', date: '2026-12-07', startedAt: NOW - 4 * 60_000 }
    const on = buildPushSnapshot(timed, timer, NOW)
    expect(on.timerEndsAt).toBe(NOW + 6 * 60_000)
    expect(on.timerLabel).toBe('Focus')
    expect(buildPushSnapshot({ ...timed, settings: { ...timed.settings, timerAlert: false } }, timer, NOW).timerEndsAt).toBeUndefined()
  })
})

describe('startPushSync', () => {
  afterEach(() => { vi.useRealTimers() })
  let n = 0
  async function setup(settings: Partial<ReturnType<typeof dataWith>['settings']>, permission: 'granted' | 'default' = 'granted') {
    const db = new TelosDB(`push-sync-${n++}`)
    const data = dataWith({ habits: [habit({ id: 'a', reminder: '07:00' })], settings: { ...dataWith().settings, ...settings } })
    await replaceAll(db, data)
    const store = new Store(db, data)
    const post = vi.fn(async (_b: Record<string, unknown>) => true)
    const deps: SyncDeps = { permission: () => permission, subscribe: async () => ({ endpoint: 'https://push.example/abc', toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }) }) as unknown as PushSubscription, post, now: () => NOW }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) // after the database is ready, which needs real timers
    const stop = startPushSync(store, deps, 100)
    return { store, post, stop }
  }
  it('sends the schedule once when reminders are on and allowed, and not again when nothing changed', async () => {
    const { store, post, stop } = await setup({ remindersOn: true })
    await vi.advanceTimersByTimeAsync(300)
    expect(post).toHaveBeenCalledTimes(1)
    expect(post.mock.calls[0][0]).toMatchObject({ subscription: { endpoint: 'https://push.example/abc' }, tz: expect.any(String), prefs: { v: 1 } })
    store.updateSettings({ haptics: false }) // not part of what the server needs
    await vi.advanceTimersByTimeAsync(300)
    expect(post).toHaveBeenCalledTimes(1)
    stop()
  })
  it('sends again when the schedule changes', async () => {
    const { store, post, stop } = await setup({ remindersOn: true })
    await vi.advanceTimersByTimeAsync(300)
    await store.updateSettings({ summaryTime: '19:30' })
    await vi.advanceTimersByTimeAsync(300)
    expect(post).toHaveBeenCalledTimes(2)
    expect((post.mock.calls[1][0] as { prefs: { summaryTime: string } }).prefs.summaryTime).toBe('19:30')
    stop()
  })
  it('tells the server to forget this phone when reminders are off', async () => {
    const { post, stop } = await setup({ remindersOn: false })
    await vi.advanceTimersByTimeAsync(300)
    expect(post).toHaveBeenCalledWith({ action: 'remove', endpoint: 'https://push.example/abc' })
    stop()
  })
  it('does nothing until the browser has allowed notifications', async () => {
    const { post, stop } = await setup({ remindersOn: true }, 'default')
    await vi.advanceTimersByTimeAsync(300)
    expect(post).not.toHaveBeenCalled()
    stop()
  })
})
