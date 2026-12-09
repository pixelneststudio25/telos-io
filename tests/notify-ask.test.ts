import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NOTIFY_ASKED_KEY, canAskNotifications, markNotifyAsked, notifyAsked, reminderToast, turnOnReminders } from '../src/lib/notifyAsk'
import { DEVICE_KEYS, Store } from '../src/state/store'
import { TelosDB, replaceAll } from '../src/state/db'
import { dataWith } from './helpers'

describe('the reminders ask', () => {
  beforeEach(() => localStorage.removeItem(NOTIFY_ASKED_KEY))
  afterEach(() => vi.unstubAllGlobals())

  it('is only possible where delivery works and nothing has been decided yet', () => {
    const ok = { permission: 'default' as const, configured: true, remindersOn: false, asked: false }
    expect(canAskNotifications(ok)).toBe(true)
    expect(canAskNotifications({ ...ok, configured: false })).toBe(false)
    expect(canAskNotifications({ ...ok, remindersOn: true })).toBe(false)
    expect(canAskNotifications({ ...ok, asked: true })).toBe(false)
    for (const permission of ['granted', 'denied', 'unsupported'] as const) expect(canAskNotifications({ ...ok, permission })).toBe(false)
  })

  it('remembers that it asked, and Erase forgets', () => {
    expect(notifyAsked()).toBe(false)
    markNotifyAsked()
    expect(notifyAsked()).toBe(true)
    expect(DEVICE_KEYS).toContain(NOTIFY_ASKED_KEY)
  })

  it('counts as asked when storage is unavailable, so it never nags', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } })
    expect(notifyAsked()).toBe(true)
    expect(() => markNotifyAsked()).not.toThrow()
  })

  async function store() {
    const data = dataWith({})
    const db = new TelosDB(`notify-ask-${Math.random()}`)
    await replaceAll(db, data)
    return new Store(db, data)
  }
  function notification(answer: 'granted' | 'denied') {
    const N = { permission: 'default', requestPermission: vi.fn(async () => { N.permission = answer }) }
    vi.stubGlobal('Notification', N)
    return N
  }

  it('switches Reminders on only when the person allows notifications', async () => {
    const s = await store()
    notification('granted')
    expect(await turnOnReminders(s)).toBe('granted')
    expect(s.getSnapshot().data.settings.remindersOn).toBe(true)
  })

  it('leaves Reminders off when notifications are refused', async () => {
    const s = await store()
    notification('denied')
    expect(await turnOnReminders(s)).toBe('denied')
    expect(s.getSnapshot().data.settings.remindersOn).toBe(false)
  })

  it('says what happened, in plain words', () => {
    expect(reminderToast('granted')).toContain('Reminders on')
    expect(reminderToast('denied')).toContain('weren’t allowed')
  })
})
