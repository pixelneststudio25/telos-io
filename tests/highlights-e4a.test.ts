import { describe, expect, it } from 'vitest'
import { SPOTLIGHT_POOL, badgeHighlight, cardPriority, chooseCards, spotlightHighlight, type CardId } from '../src/domain/highlights'
import { dayPart } from '../src/domain/dayPart'
import { addDays } from '../src/domain/dates'
import { dataWith, doneLogs, habit, span } from './helpers'

// 2026-12-07 is a Monday, so 2026-12-16 is a Wednesday. The default week runs Monday to Sunday.
const TODAY = '2026-12-16'
const solo = habit({ id: 'a', name: 'Water' })
const run = (days: number) => dataWith({ habits: [solo], logs: doneLogs('a', ...span(addDays(TODAY, -(days - 1)), TODAY)) })

describe('next badge offers the 7-day streak even when a perfect week is next', () => {
  it('shows the streak badge once the run is 30% of the way, with no perfect week yet', () => {
    expect(badgeHighlight(run(5), TODAY)).toEqual({ id: 'streak-7', kind: 'streak', current: 5, target: 7 })
    expect(badgeHighlight(run(3), TODAY)).toEqual({ id: 'streak-7', kind: 'streak', current: 3, target: 7 })
  })
  it('stays quiet for a run shorter than that', () => {
    expect(badgeHighlight(run(2), TODAY)).toBeNull()
    expect(badgeHighlight(run(1), TODAY)).toBeNull()
  })
  it('skips a streak badge that is already earned and moves on to the next one', () => {
    // 9 days, Tuesday to Wednesday: seven in a row is earned, but no whole Monday-to-Sunday week is perfect.
    expect(badgeHighlight(run(9), TODAY)).toEqual({ id: 'streak-30', kind: 'streak', current: 9, target: 30 })
  })
  it('still puts the first perfect day first when part of today is done', () => {
    const w = habit({ id: 'w', name: 'Walk', order: 1 })
    const d = dataWith({ habits: [solo, w], logs: [...doneLogs('a', ...span(addDays(TODAY, -4), TODAY))] })
    expect(badgeHighlight(d, TODAY)).toMatchObject({ id: 'first-perfect-day', kind: 'perfect-day', current: 1, target: 2 })
  })
})

describe('habit spotlight', () => {
  // The 30 days ending yesterday for TODAY are 11-16 to 12-15. A habit made on 10-01 has all 30 as scheduled days.
  const old = (p: Record<string, unknown> = {}) => habit({ id: 'a', name: 'Water', createdAt: '2026-10-01', ...p })
  const window = span('2026-11-16', '2026-12-15')
  const logs = (id: string, every: number) => doneLogs(id, ...window.filter((_, i) => i % every !== 0))

  it('is null for a new account, and for a habit without enough history', () => {
    expect(spotlightHighlight(dataWith({ habits: [] }), TODAY)).toBeNull()
    expect(spotlightHighlight(dataWith({ habits: [old({ createdAt: '2026-12-15' })], logs: doneLogs('a', '2026-12-15') }), TODAY)).toBeNull()
  })
  it('needs 14 scheduled days: 14 is enough, 13 is not', () => {
    const ten = (created: string) => dataWith({ habits: [old({ createdAt: created })], logs: doneLogs('a', ...span(created, '2026-12-15').slice(0, 10)) })
    expect(spotlightHighlight(ten('2026-12-02'), TODAY)).toMatchObject({ done: 10, eligible: 14 })
    expect(spotlightHighlight(ten('2026-12-03'), TODAY)).toBeNull()
  })
  it('needs 10 days done and a 60% rate: 18 of 30 is enough, 17 of 30 is not, and 9 done is not', () => {
    const some = (n: number) => dataWith({ habits: [old()], logs: doneLogs('a', ...window.slice(0, n)) })
    expect(spotlightHighlight(some(18), TODAY)).toMatchObject({ done: 18, eligible: 30 })
    expect(spotlightHighlight(some(17), TODAY)).toBeNull()
    expect(spotlightHighlight(dataWith({ habits: [old({ createdAt: '2026-12-02' })], logs: doneLogs('a', ...span('2026-12-02', '2026-12-15').slice(0, 9)) }), TODAY)).toBeNull()
  })
  it('leaves out weekly-goal and archived habits however well they did', () => {
    const everyDay = doneLogs('a', ...window)
    expect(spotlightHighlight(dataWith({ habits: [old({ weeklyTarget: 3 })], logs: everyDay }), TODAY)).toBeNull()
    expect(spotlightHighlight(dataWith({ habits: [old({ archivedAt: '2026-12-01' })], logs: everyDay }), TODAY)).toBeNull()
  })
  it('does not move when today is ticked, because the window ends yesterday', () => {
    const before = dataWith({ habits: [old()], logs: doneLogs('a', ...window) })
    const after = { ...before, logs: [...before.logs, ...doneLogs('a', TODAY)] }
    expect(spotlightHighlight(after, TODAY)).toEqual(spotlightHighlight(before, TODAY))
  })
  it('takes turns between the three steadiest habits by date, never the fourth, and is the same all day', () => {
    const hs = ['h1', 'h2', 'h3', 'h4'].map((id, i) => old({ id, name: `Habit ${i + 1}`, order: i }))
    const d = dataWith({ habits: hs, logs: [...doneLogs('h1', ...span('2026-11-10', '2026-12-30')), ...logs('h2', 10), ...logs('h3', 5), ...logs('h4', 3)] })
    const picks = span('2026-12-14', '2026-12-19').map((day) => spotlightHighlight(d, day)!.id)
    expect(new Set(picks)).toEqual(new Set(['h1', 'h2', 'h3']))
    expect(picks).not.toContain('h4')
    expect(SPOTLIGHT_POOL).toBe(3)
    expect(spotlightHighlight(d, TODAY)).toEqual(spotlightHighlight(d, TODAY))
  })
})

describe('where the spotlight card sits in the order', () => {
  const all: CardId[] = ['season', 'challenge', 'insight', 'yesterday', 'recap', 'badge', 'spotlight']
  it('ranks below every other card in every part of the day and week, so it is the first one cut', () => {
    for (const hour of [8, 13, 19]) for (const weekDay of [0, 3, 6]) {
      const c = { part: dayPart(hour), weekDay }
      for (const id of all.filter((x) => x !== 'spotlight')) expect(cardPriority('spotlight', c), `${id} ${hour} ${weekDay}`).toBeLessThan(cardPriority(id, c))
    }
  })
  it('is cut when every card is available, and shown when there is room', () => {
    expect(chooseCards(all, { part: dayPart(13), weekDay: 3 })).not.toContain('spotlight')
    expect(chooseCards(['yesterday', 'spotlight'], { part: dayPart(13), weekDay: 3 })).toEqual(['yesterday', 'spotlight'])
  })
})
