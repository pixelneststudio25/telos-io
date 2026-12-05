import { describe, expect, it } from 'vitest'
import { dueNotifications, localNow, timerPayload, type PushPrefs } from '../supabase/functions/_shared/due'

const prefs = (p: Partial<PushPrefs> = {}): PushPrefs => ({
  v: 1, hideNames: false, summaryTime: '20:00', recapDay: 0, recapTime: '18:00',
  habits: [{ id: 'a', name: 'Read', time: '07:00', days: [1, 2, 3, 4, 5], canDone: true }],
  today: { date: '2026-12-07', openCount: 3, doneIds: [] }, ...p,
})
const mon = (hhmm: string, date = '2026-12-07') => ({ dow: 1, hhmm, date })

describe('localNow', () => {
  it('reads weekday, time and date in the person’s own zone', () => {
    // 2026-12-06 23:30 UTC is already Monday 00:30 in Lagos (UTC+1).
    const t = Date.UTC(2026, 11, 6, 23, 30)
    expect(localNow('Africa/Lagos', t)).toEqual({ dow: 1, hhmm: '00:30', date: '2026-12-07' })
    expect(localNow('UTC', t)).toEqual({ dow: 0, hhmm: '23:30', date: '2026-12-06' })
  })
  it('falls back to UTC for an unknown zone and never reports hour 24', () => {
    expect(localNow('Not/AZone', Date.UTC(2026, 11, 7, 0, 5)).hhmm).toBe('00:05')
  })
})

describe('dueNotifications', () => {
  it('sends a habit reminder at its minute on its days only', () => {
    const [p] = dueNotifications(prefs(), mon('07:00'))
    expect(p).toMatchObject({ kind: 'habit', tag: 'habit-a', habitId: 'a', canDone: true, title: 'Read' })
    expect(dueNotifications(prefs(), mon('07:01'))).toEqual([])
    expect(dueNotifications(prefs(), { dow: 0, hhmm: '07:00', date: '2026-12-06' })).toEqual([])
  })
  it('skips a habit already done today, but trusts the list only when it is from today', () => {
    const done = prefs({ today: { date: '2026-12-07', openCount: 0, doneIds: ['a'] } })
    expect(dueNotifications(done, mon('07:00'))).toEqual([])
    expect(dueNotifications(done, mon('07:00', '2026-12-14'))).toHaveLength(1)
  })
  it('hides names when asked', () => {
    const [p] = dueNotifications(prefs({ hideNames: true, habits: [{ id: 'a', time: '07:00', days: [1], canDone: false }] }), mon('07:00'))
    expect(p.title).toBe('A habit is due')
    expect(JSON.stringify(p)).not.toContain('Read')
  })
  it('sends the daily summary with the open count, or nothing when all is done', () => {
    expect(dueNotifications(prefs(), mon('20:00'))[0]).toMatchObject({ kind: 'summary', tag: 'summary' })
    expect(dueNotifications(prefs(), mon('20:00'))[0].body).toContain('3 still open')
    expect(dueNotifications(prefs({ today: { date: '2026-12-07', openCount: 0, doneIds: [] } }), mon('20:00'))).toEqual([])
    expect(dueNotifications(prefs(), mon('20:00', '2026-12-14'))[0].body).not.toMatch(/\d/)
  })
  it('sends the weekly recap on its day and time', () => {
    expect(dueNotifications(prefs(), { dow: 0, hhmm: '18:00', date: '2026-12-06' })[0]).toMatchObject({ kind: 'recap', tag: 'recap' })
    expect(dueNotifications(prefs(), mon('18:00'))).toEqual([])
  })
  it('keeps quiet hours silent, including across midnight', () => {
    const q = prefs({ quiet: { from: '22:00', to: '08:00' } })
    expect(dueNotifications(q, mon('07:00'))).toEqual([])
    expect(dueNotifications(q, mon('08:00')).length).toBe(0) // nothing is due at 08:00
    expect(dueNotifications(prefs({ quiet: { from: '22:00', to: '06:00' } }), mon('07:00'))).toHaveLength(1)
  })
  it('words the timer notice with or without a name', () => {
    expect(timerPayload('Read')).toMatchObject({ kind: 'timer', tag: 'timer', body: 'Read is done.' })
    expect(timerPayload(null).body).toBe('Your timer has ended.')
  })
})
