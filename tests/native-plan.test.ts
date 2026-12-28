import { describe, expect, it } from 'vitest'
import { planReminders } from '../src/lib/nativePlan'
import type { PushPrefs } from '../supabase/functions/_shared/due'

const prefs: PushPrefs = { v: 1, hideNames: false, summaryTime: '21:00', recapDay: 0, recapTime: '18:00',
  habits: [{ id: 'a', name: 'Read', time: '08:00', days: [0, 1, 2, 3, 4, 5, 6], canDone: true }],
  today: { date: '2026-12-28', openCount: 0, doneIds: ['a'] } }
const now = new Date(2026, 11, 28, 6, 0).getTime()

describe('reminders planned on the phone', () => {
  it('skips what is already done today and plans the days after', () => {
    const habit = planReminders(prefs, now).filter((p) => p.kind === 'habit')
    expect(habit).toHaveLength(13)
    expect(new Date(habit[0].at).getDate()).toBe(29)
  })
  it('respects quiet hours', () => {
    expect(planReminders({ ...prefs, quiet: { from: '07:00', to: '09:00' } }, now).some((p) => p.kind === 'habit')).toBe(false)
  })
  it('adds a timer that has not ended', () => {
    expect(planReminders(prefs, now, { endsAt: now + 60_000, label: 'Read' })[0].kind).toBe('timer')
  })
})
