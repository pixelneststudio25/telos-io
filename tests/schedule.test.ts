import { emptyDays, isDone, isScheduled, itemsForDay, weekProgress } from '../src/domain/schedule'
import { ctx, D, doneOn, habit, item } from './helpers'

describe('isScheduled', () => {
  it('follows weekdays', () => {
    const h = habit({ days: [1, 3] })
    expect(isScheduled(h, D.mon, ctx())).toBe(true)
    expect(isScheduled(h, D.tue, ctx())).toBe(false)
  })
  it('ignores days before creation and after the end date', () => {
    const h = habit({ createdAt: D.tue, endsAt: D.thu })
    expect([D.mon, D.tue, D.thu, D.fri].map((k) => isScheduled(h, k, ctx()))).toEqual([false, true, true, false])
  })
  it('skips archived and paused days', () => {
    expect(isScheduled(habit({ archivedAt: D.wed }), D.thu, ctx())).toBe(false)
    expect(isScheduled(habit(), D.thu, ctx([], { paused: (k) => k === D.thu }))).toBe(false)
  })
  it('weekly-target habits run every day', () => {
    expect(isScheduled(habit({ weeklyTarget: 3, days: [] }), D.sat, ctx())).toBe(true)
  })
  it('weekly-target checklists only appear on days when an item applies', () => {
    const h = habit({ type: 'checklist', weeklyTarget: 3, daysMode: 'derived', items: [item('mon', [1])] })
    expect(isScheduled(h, D.mon, ctx())).toBe(true)
    expect(isScheduled(h, D.tue, ctx())).toBe(false)
  })
})

describe('checklist items by weekday', () => {
  const h = habit({
    type: 'checklist', daysMode: 'derived',
    items: [item('water', 'all', { order: 0 }), item('stretch', [1, 3, 5], { order: 1 }), item('plan', [0], { order: 2 })],
  })
  it('shows only the items that apply on a day, in order', () => {
    expect(itemsForDay(h, D.mon).map((i) => i.id)).toEqual(['water', 'stretch'])
    expect(itemsForDay(h, D.tue).map((i) => i.id)).toEqual(['water'])
    expect(itemsForDay(h, D.sun).map((i) => i.id)).toEqual(['water', 'plan'])
  })
  it('keeps history when an item is archived', () => {
    const a = habit({ type: 'checklist', items: [item('water'), item('old', 'all', { archivedAt: D.thu })] })
    expect(itemsForDay(a, D.wed).map((i) => i.id)).toEqual(['water', 'old'])
    expect(itemsForDay(a, D.thu).map((i) => i.id)).toEqual(['water'])
  })
  it('ignores items created after the day', () => {
    const a = habit({ type: 'checklist', items: [item('late', 'all', { createdAt: D.thu })] })
    expect(itemsForDay(a, D.wed)).toEqual([])
  })
  it('keeps an item’s previous weekday schedule after it is edited', () => {
    const a = habit({ type: 'checklist', daysMode: 'derived', items: [item('stretch', [5], {
      createdAt: D.mon, scheduleUpdatedAt: D.thu,
      scheduleHistory: [{ from: D.mon, until: D.thu, days: [2, 4] }],
    })] })
    expect(itemsForDay(a, D.mon).map((x) => x.id)).toEqual([])
    expect(itemsForDay(a, D.tue).map((x) => x.id)).toEqual(['stretch']) // The previous Tuesday schedule remains visible.
    expect(itemsForDay(a, D.thu).map((x) => x.id)).toEqual([])
    expect(itemsForDay(a, D.fri).map((x) => x.id)).toEqual(['stretch']) // The new Friday schedule begins on Thursday.
  })
  it('derived days run only when an item applies', () => {
    const a = habit({ type: 'checklist', daysMode: 'derived', items: [item('x', [2])] })
    expect(isScheduled(a, D.tue, ctx())).toBe(true)
    expect(isScheduled(a, D.wed, ctx())).toBe(false)
  })
  it('warns about set days with no items', () => {
    const a = habit({ type: 'checklist', daysMode: 'set', days: [1, 2], items: [item('x', [1])] })
    expect(emptyDays(a, D.thu)).toEqual([2])
  })
  it('is done only when every item for that day is ticked', () => {
    const log = { habitId: 'h1', date: D.mon, done: false, items: ['water'] }
    expect(isDone(h, log, D.mon)).toBe(false)
    expect(isDone(h, { ...log, items: ['water', 'stretch'] }, D.mon)).toBe(true)
    expect(isDone(h, { ...log, date: D.tue }, D.tue)).toBe(true) // Tuesday only needs water
  })
})

describe('isDone by type', () => {
  it('counts', () => {
    const h = habit({ type: 'count', goal: 8 })
    expect(isDone(h, { habitId: 'h1', date: D.mon, done: false, value: 7 }, D.mon)).toBe(false)
    expect(isDone(h, { habitId: 'h1', date: D.mon, done: false, value: 8 }, D.mon)).toBe(true)
  })
  it('timers accumulate seconds', () => {
    const h = habit({ type: 'timer', minutes: 10 })
    expect(isDone(h, { habitId: 'h1', date: D.mon, done: false, seconds: 599 }, D.mon)).toBe(false)
    expect(isDone(h, { habitId: 'h1', date: D.mon, done: false, seconds: 600 }, D.mon)).toBe(true)
  })
  it('has no log means not done', () => expect(isDone(habit(), undefined, D.mon)).toBe(false))
})

describe('weekProgress', () => {
  it('counts completions in a Monday-start week', () => {
    const h = habit({ weeklyTarget: 3 })
    expect(weekProgress(h, ctx(doneOn(D.mon, D.wed, D.sun)), D.thu, 1)).toEqual({ done: 3, target: 3 })
    expect(weekProgress(h, ctx(doneOn('2026-11-29')), D.thu, 0)).toEqual({ done: 1, target: 3 }) // Sunday-start week begins 11-29
    expect(weekProgress(h, ctx(doneOn('2026-11-29')), D.thu, 1)).toEqual({ done: 0, target: 3 }) // Monday-start week does not include it
  })
})
