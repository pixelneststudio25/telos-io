import { describe, expect, it } from 'vitest'
import { HARD_CAP, MAX_CARDS, badgeHighlight, cardPriority, chooseCards, daysIntoWeek, recapHighlight, yesterdayHighlight, type CardId } from '../src/domain/highlights'
import { dayPart } from '../src/domain/dayPart'
import { dataWith, doneLogs, habit, span } from './helpers'

// 2026-11-30 is a Monday; the default week starts on Monday. "Today" below is Monday 12-07, so last week is 11-30 to 12-06.
const MON = '2026-12-07'
const a = habit({ id: 'a', name: 'Water' })
const b = habit({ id: 'b', name: 'Walk', order: 1 })

describe('yesterday highlight', () => {
  it('counts what was done and not done, and names both', () => {
    const d = dataWith({ habits: [a, b], logs: doneLogs('a', '2026-12-06') })
    const y = yesterdayHighlight(d, MON)!
    expect([y.date, y.done, y.total]).toEqual(['2026-12-06', 1, 2])
    expect(y.doneHabits.map((h) => h.name)).toEqual(['Water'])
    expect(y.notDone.map((h) => h.name)).toEqual(['Walk'])
  })
  it('names the habit on the longest run, only from two days up', () => {
    const run = dataWith({ habits: [a, b], logs: [...doneLogs('a', '2026-12-04', '2026-12-05', '2026-12-06'), ...doneLogs('b', '2026-12-06')] })
    expect(yesterdayHighlight(run, MON)!.strongest).toEqual({ id: 'a', name: 'Water', streak: 3 })
    const single = dataWith({ habits: [b], logs: doneLogs('b', '2026-12-06') })
    expect(yesterdayHighlight(single, MON)!.strongest).toBeNull()
  })
  it('is absent when nothing was scheduled yesterday, so a new account sees no empty card', () => {
    expect(yesterdayHighlight(dataWith({ habits: [] }), MON)).toBeNull()
    const weekdaysOnly = habit({ id: 'w', days: [1, 2, 3, 4, 5] }) // Sunday is not scheduled
    expect(yesterdayHighlight(dataWith({ habits: [weekdaysOnly] }), MON)).toBeNull()
  })
  it('reuses a day view that is passed in', async () => {
    const { buildDay, makeCtx } = await import('../src/domain/today')
    const d = dataWith({ habits: [a], logs: doneLogs('a', '2026-12-06') })
    const ctx = makeCtx(d)
    expect(yesterdayHighlight(d, MON, ctx, buildDay(d, '2026-12-06', MON, ctx))).toEqual(yesterdayHighlight(d, MON))
  })
})

describe('week recap highlight', () => {
  const lastWeek = span('2026-11-30', '2026-12-06')
  it('counts days into the week', () => {
    expect(daysIntoWeek(dataWith(), '2026-12-07')).toBe(0)
    expect(daysIntoWeek(dataWith(), '2026-12-10')).toBe(3)
  })
  it('shows the week that just ended with its best habit and one gentle nudge', () => {
    const d = dataWith({ habits: [a, b], logs: [...doneLogs('a', ...lastWeek), ...doneLogs('b', lastWeek[0], lastWeek[1])] })
    const r = recapHighlight(d, MON)!
    expect(r.best?.name).toBe('Water')
    expect(r.nudge?.name).toBe('Walk')
    expect(r.habits.map((h) => [h.name, h.done, h.eligible])).toEqual([['Water', 7, 7], ['Walk', 2, 7]])
  })
  it('never nudges the best habit, and not at all when everything went well', () => {
    const solo = dataWith({ habits: [b], logs: doneLogs('b', lastWeek[0], lastWeek[1]) })
    const r = recapHighlight(solo, MON)
    expect(r?.nudge?.id).not.toBe(r?.best?.id)
    const great = dataWith({ habits: [a, b], logs: [...doneLogs('a', ...lastWeek), ...doneLogs('b', ...lastWeek)] })
    expect(recapHighlight(great, MON)!.nudge).toBeNull()
  })
  it('goes away after the first three days of the week', () => {
    const d = dataWith({ habits: [a], logs: doneLogs('a', ...lastWeek) })
    expect(recapHighlight(d, '2026-12-09')).not.toBeNull() // day 3 of 3: Wednesday
    expect(recapHighlight(d, '2026-12-10')).toBeNull()
  })
  it('stays hidden until that week had enough scored days to say anything', () => {
    expect(recapHighlight(dataWith({ habits: [habit({ id: 'n', createdAt: '2026-12-05' })] }), MON)).toBeNull()
    expect(recapHighlight(dataWith({ habits: [] }), MON)).toBeNull()
  })
})

describe('next badge highlight', () => {
  it('shows progress toward the first perfect day once part of today is done', () => {
    const d = dataWith({ habits: [a, b], logs: doneLogs('a', MON) })
    const h = badgeHighlight(d, MON)
    expect(h).toMatchObject({ id: 'first-perfect-day', kind: 'perfect-day', current: 1, target: 2 })
  })
  it('stays quiet at the start of the day, at the end of it, and with a single habit', () => {
    expect(badgeHighlight(dataWith({ habits: [a, b] }), MON)).toBeNull()
    expect(badgeHighlight(dataWith({ habits: [a, b], logs: [...doneLogs('a', MON), ...doneLogs('b', MON)] }), MON)).not.toMatchObject({ kind: 'perfect-day' })
    expect(badgeHighlight(dataWith({ habits: [a] }), MON)).toBeNull()
  })
  it('shows a streak badge only once the person is partway there', () => {
    // A perfect week and a 21-day run are already earned, so the next badge is the 30-day streak; today is day 10 of a new run.
    const earlier = span('2026-11-02', '2026-11-22')
    const run = (from: string) => dataWith({ habits: [a], logs: doneLogs('a', ...earlier, ...span(from, MON)) })
    expect(badgeHighlight(run('2026-11-28'), MON)).toMatchObject({ id: 'streak-30', kind: 'streak', current: 10, target: 30 })
    expect(badgeHighlight(run('2026-11-30'), MON)).toBeNull() // 8 days is under 30% of the way
  })
  it('has no card while the next badge is the first perfect week', () => {
    const d = dataWith({ habits: [a, b], logs: [...doneLogs('a', MON), ...doneLogs('b', MON)] })
    expect(badgeHighlight(d, MON)).toBeNull()
  })
})

describe('choosing and ordering the cards', () => {
  const all: CardId[] = ['season', 'challenge', 'insight', 'yesterday', 'recap', 'badge']
  const ctx = (hour: number, weekDay = 4) => ({ part: dayPart(hour), weekDay })
  it('keeps Today plus the others within five cards, and never above the hard cap', () => {
    expect(chooseCards(all, ctx(13))).toHaveLength(MAX_CARDS - 1)
    expect(chooseCards(all, ctx(13), 50)).toHaveLength(HARD_CAP - 1)
  })
  it('leads with yesterday in the morning and with the recap on the first day of the week', () => {
    expect(chooseCards(all, ctx(8))[0]).toBe('yesterday')
    expect(chooseCards(['insight', 'yesterday', 'badge'], ctx(8))[0]).toBe('yesterday')
    expect(chooseCards(['insight', 'yesterday', 'recap'], ctx(13, 0))[0]).toBe('recap')
    expect(chooseCards(['insight', 'yesterday', 'recap'], ctx(13, 4))[0]).toBe('yesterday')
  })
  it('lifts the badge in the evening', () => {
    expect(cardPriority('badge', ctx(19))).toBeGreaterThan(cardPriority('insight', ctx(19)))
    expect(cardPriority('badge', ctx(13))).toBeLessThan(cardPriority('insight', ctx(13)))
  })
  it('keeps the given order for equal priorities and drops cards that are not available', () => {
    expect(chooseCards(['insight'], ctx(13))).toEqual(['insight'])
    expect(chooseCards([], ctx(13))).toEqual([])
  })
})
