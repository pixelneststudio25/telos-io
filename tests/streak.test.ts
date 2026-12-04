import { currentStreak, weeklyStreak } from '../src/domain/streak'
import { addDays } from '../src/domain/dates'
import { ctx, D, doneOn, habit } from './helpers'

describe('currentStreak', () => {
  it('counts consecutive done days up to today', () => {
    expect(currentStreak(habit(), ctx(doneOn(D.tue, D.wed, D.thu)), D.thu)).toBe(3)
  })
  it('does not break on a day not yet done today', () => {
    expect(currentStreak(habit(), ctx(doneOn(D.tue, D.wed)), D.thu)).toBe(2)
  })
  it('breaks on a past miss', () => {
    expect(currentStreak(habit(), ctx(doneOn(D.mon, D.wed, D.thu)), D.thu)).toBe(2)
  })
  it('treats skipped days as neutral', () => {
    const logs = [...doneOn(D.mon, D.wed, D.thu), { habitId: 'h1', date: D.tue, done: false, skipped: true }]
    expect(currentStreak(habit(), ctx(logs), D.thu)).toBe(3)
  })
  it('treats shielded days as neutral', () => {
    expect(currentStreak(habit(), ctx(doneOn(D.mon, D.wed, D.thu), { shields: [`h1|${D.tue}`] }), D.thu)).toBe(3)
  })
  it('treats paused days as neutral', () => {
    expect(currentStreak(habit(), ctx(doneOn(D.mon, D.wed, D.thu), { paused: (k) => k === D.tue }), D.thu)).toBe(3)
  })
  it('forgives misses inside the weekly allowance', () => {
    expect(currentStreak(habit({ allowedMisses: 1 }), ctx(doneOn(D.mon, D.wed, D.thu)), D.thu)).toBe(3)
  })
  it('breaks when a week exceeds its allowance', () => {
    expect(currentStreak(habit({ allowedMisses: 1 }), ctx(doneOn(D.wed, D.thu)), D.thu)).toBe(2)
  })
  it('ignores days before the habit existed', () => {
    expect(currentStreak(habit({ createdAt: D.wed }), ctx(doneOn(D.wed, D.thu)), D.thu)).toBe(2)
  })
  it('respects the track-streak switch', () => {
    expect(currentStreak(habit({ trackStreak: false }), ctx(doneOn(D.wed, D.thu)), D.thu)).toBe(0)
  })
  it('only counts scheduled days', () => {
    expect(currentStreak(habit({ days: [1, 3] }), ctx(doneOn(D.mon, D.wed)), D.thu)).toBe(2)
  })
})

describe('weeklyStreak', () => {
  const h = habit({ weeklyTarget: 2 })
  it('counts consecutive weeks that met the target', () => {
    const logs = doneOn(addDays(D.mon, -7), addDays(D.tue, -7), D.mon, D.tue)
    expect(weeklyStreak(h, ctx(logs), D.thu)).toBe(2)
  })
  it('does not break on a current week still in progress', () => {
    expect(weeklyStreak(h, ctx(doneOn(addDays(D.mon, -7), addDays(D.tue, -7))), D.thu)).toBe(1)
  })
  it('breaks on a past week that missed', () => {
    expect(weeklyStreak(h, ctx(doneOn(D.mon, D.tue)), D.thu)).toBe(1)
  })

  it('does not break across a fully paused week', () => {
    const habitWithEarlierStart = habit({ weeklyTarget: 2, createdAt: '2026-11-16' })
    const logs = doneOn('2026-11-16', '2026-11-17')
    const paused = ctx(logs, { paused: (key) => key >= '2026-11-23' && key <= '2026-11-29' })
    expect(weeklyStreak(habitWithEarlierStart, paused, D.fri)).toBe(1)
  })

  it('scales the weekly target to the available days during a partial Pause', () => {
    const habitWithTargetThree = habit({ weeklyTarget: 3, createdAt: '2026-11-23' })
    const logs = doneOn('2026-11-28', '2026-11-29')
    const paused = ctx(logs, { paused: (key) => key >= '2026-11-23' && key <= '2026-11-27' })
    expect(weeklyStreak(habitWithTargetThree, paused, D.fri)).toBe(1)
  })

  it('does not score a final partial week after a habit end date', () => {
    const endingHabit = habit({ weeklyTarget: 2, createdAt: '2026-11-16', endsAt: '2026-11-25' })
    const logs = doneOn('2026-11-23', '2026-11-24')
    expect(weeklyStreak(endingHabit, ctx(logs), '2026-11-25')).toBe(0)
  })
})
