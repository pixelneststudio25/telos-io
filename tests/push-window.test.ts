import { describe, expect, it } from 'vitest'
import { MAX_CATCHUP_MINUTES, dueInWindow, testPayload, type PushPrefs } from '../supabase/functions/_shared/due'

// 2026-12-07 is a Monday. All times below are UTC, and the person's zone is UTC too.
const at = (hh: number, mm: number, ss = 0, ms = 0) => Date.UTC(2026, 11, 7, hh, mm, ss, ms)
const prefs = (p: Partial<PushPrefs> = {}): PushPrefs => ({
  v: 1, hideNames: false, summaryTime: '20:00', recapDay: 0, recapTime: '18:00',
  habits: [{ id: 'a', name: 'Read', time: '07:00', days: [1], canDone: true }],
  today: { date: '2026-12-06', openCount: 0, doneIds: [] }, ...p,
})
const tags = (list: { tag: string }[]) => list.map((x) => x.tag)

describe('dueInWindow', () => {
  it('delivers a reminder on the normal one-minute tick', () => {
    expect(tags(dueInWindow(prefs(), 'UTC', at(6, 59, 0, 30), at(7, 0, 0, 30)))).toEqual(['habit-a'])
  })
  it('does not deliver it twice across consecutive runs', () => {
    const first = dueInWindow(prefs(), 'UTC', at(6, 59, 0, 30), at(7, 0, 0, 30))
    const next = dueInWindow(prefs(), 'UTC', at(7, 0, 0, 30), at(7, 1, 0, 30))
    expect(first).toHaveLength(1)
    expect(next).toEqual([])
  })
  it('still delivers when a cron tick is late or skipped', () => {
    // The run for 07:00 never happened; the next one is at 07:02.
    expect(tags(dueInWindow(prefs(), 'UTC', at(6, 59, 0, 30), at(7, 2, 0, 30)))).toEqual(['habit-a'])
  })
  it('delivers a reminder whose minute starts exactly on a run boundary only once', () => {
    expect(dueInWindow(prefs(), 'UTC', at(6, 59), at(7, 0))).toHaveLength(1)
    expect(dueInWindow(prefs(), 'UTC', at(7, 0), at(7, 1))).toEqual([])
  })
  it('never replays more than the catch-up limit after a long outage', () => {
    const run = dueInWindow(prefs(), 'UTC', at(6, 0), at(7, 0) + (MAX_CATCHUP_MINUTES + 5) * 60_000)
    expect(run).toEqual([])
    expect(dueInWindow(prefs(), 'UTC', at(6, 0), at(7, 5))).toHaveLength(1)
  })
  it('covers several different reminders in one catch-up', () => {
    const p = prefs({ habits: [{ id: 'a', name: 'Read', time: '07:00', days: [1], canDone: true }, { id: 'b', name: 'Walk', time: '07:02', days: [1], canDone: true }] })
    expect(tags(dueInWindow(p, 'UTC', at(6, 59, 0, 30), at(7, 3, 0, 30)))).toEqual(['habit-a', 'habit-b'])
  })
  it('keeps quiet hours silent while catching up', () => {
    const p = prefs({ quiet: { from: '06:00', to: '08:00' } })
    expect(dueInWindow(p, 'UTC', at(6, 59, 0, 30), at(7, 3, 0, 30))).toEqual([])
  })
  it('respects the person’s own time zone', () => {
    // 06:00 UTC is 07:00 in Lagos (UTC+1).
    expect(tags(dueInWindow(prefs(), 'Africa/Lagos', at(5, 59, 0, 30), at(6, 0, 0, 30)))).toEqual(['habit-a'])
    expect(dueInWindow(prefs(), 'Africa/Lagos', at(6, 59, 0, 30), at(7, 0, 0, 30))).toEqual([])
  })
  it('has a test notification that is easy to recognise', () => {
    expect(testPayload()).toMatchObject({ kind: 'test', tag: 'test' })
  })
})
