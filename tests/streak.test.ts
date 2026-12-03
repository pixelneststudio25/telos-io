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
})
