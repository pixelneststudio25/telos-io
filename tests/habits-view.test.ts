import { describe, expect, it } from 'vitest'
import {
  buildHeatGrid, buildMonthGrid, celebrationFor, celebrationKey, dayState, filterHabits, formatKind, formatSchedule, milestoneCaption, moveHabit, nextMilestone, pauseFrom,
  reachedMilestones, reminderLine, resumeOn, ringOffset, runStart, seasonDayNumber, seasonLength, seasonStatus, totalDone, validateSeasonDraft,
} from '../src/domain/habitsView'
import { isScheduled } from '../src/domain/schedule'
import { currentStreak } from '../src/domain/streak'
import { ctx, D, doneOn, habit, item } from './helpers'

const T = D.fri // 2026-12-04, a Friday

describe('formatSchedule / formatKind / reminderLine', () => {
  it('names common rhythms and orders custom days Monday-first', () => {
    expect(formatSchedule(habit({ days: [0, 1, 2, 3, 4, 5, 6] }))).toBe('Every day')
    expect(formatSchedule(habit({ days: [1, 2, 3, 4, 5] }))).toBe('Weekdays')
    expect(formatSchedule(habit({ days: [6, 0] }))).toBe('Weekends')
    expect(formatSchedule(habit({ days: [0, 3, 4, 6] }))).toBe('Wed · Thu · Sat · Sun')
    expect(formatSchedule(habit({ days: [1, 3, 5] }))).toBe('Mon · Wed · Fri')
  })
  it('never says "On checklist days": derived checklists list their real days', () => {
    const h = habit({ type: 'checklist', daysMode: 'derived', days: [], items: [item('a', [1, 3]), item('b', [5])] })
    expect(formatSchedule(h)).toBe('Mon · Wed · Fri')
  })
  it('handles weekly targets with plurals', () => {
    expect(formatSchedule(habit({ weeklyTarget: 3 }))).toBe('3 times a week')
    expect(formatSchedule(habit({ weeklyTarget: 1 }))).toBe('1 time a week')
  })
  it('pluralises kind labels', () => {
    expect(formatKind(habit())).toBe('Done or not')
    expect(formatKind(habit({ type: 'count', goal: 8 }))).toBe('Count · goal 8')
    expect(formatKind(habit({ type: 'timer', minutes: 10 }))).toBe('Timer · 10 min')
    expect(formatKind(habit({ type: 'checklist', items: [item('a')] }))).toBe('Checklist · 1 item')
    expect(formatKind(habit({ type: 'checklist', items: [item('a'), item('b'), item('c')] }))).toBe('Checklist · 3 items')
    expect(formatKind(habit({ type: 'checklist', items: [item('a'), item('b', 'all', { archivedAt: '2026-11-02' })] }))).toBe('Checklist · 1 item')
  })
  it('shows the reminder time or none, with no time-of-day word', () => {
    expect(reminderLine(habit({ reminder: '10:05' }), 'en-US')).toMatch(/^Reminder · 10:05\sAM$/)
    expect(reminderLine(habit({ reminder: '10:05', timeOfDay: 'evening' }), 'en-US')).not.toMatch(/evening/i)
    expect(reminderLine(habit())).toBe('No reminder')
  })
})

describe('dayState precedence', () => {
  const h = habit({ createdAt: D.tue, days: [1, 2, 3, 4, 5] }) // weekdays
  it('future, before creation, off, skip, done, open, miss', () => {
    const c = ctx([{ habitId: 'h1', date: D.wed, done: true }, { habitId: 'h1', date: D.thu, done: false, skipped: true }])
    expect(dayState(h, D.sat, c, T)).toBe('fut')
    expect(dayState(h, D.mon, c, T)).toBe('pre')
    expect(dayState(h, '2026-12-05', c, '2026-12-06')).toBe('off') // Saturday not scheduled
    expect(dayState(h, D.thu, c, T)).toBe('skip')
    expect(dayState(h, D.wed, c, T)).toBe('done')
    expect(dayState(h, D.fri, c, T)).toBe('open')
    expect(dayState(h, D.tue, c, T)).toBe('miss')
  })
  it('paused and shielded days read as skipped', () => {
    expect(dayState(habit({ pauses: [{ from: D.tue, to: D.wed }] }), D.tue, ctx(), T)).toBe('skip')
    expect(dayState(habit(), D.tue, ctx([], { shields: [`h1|${D.tue}`] }), T)).toBe('skip')
    expect(dayState(habit(), D.tue, ctx([], { paused: () => true }), T)).toBe('skip')
  })
  it('weekly-target habits never show missed days', () => {
    expect(dayState(habit({ weeklyTarget: 3 }), D.tue, ctx(), T)).toBe('off')
  })
})

describe('per-habit pause keeps streaks alive', () => {
  it('a paused stretch is neutral and unscheduled', () => {
    const h = habit({ pauses: [{ from: D.wed, to: D.thu }] })
    expect(isScheduled(h, D.wed, ctx())).toBe(false)
    expect(currentStreak(h, ctx(doneOn(D.mon, D.tue, D.fri)), T)).toBe(3)
  })
  it('pause and resume produce exact ranges, and a same-day resume vanishes', () => {
    const h0 = habit()
    const paused = habit({ pauses: pauseFrom(h0, D.wed) })
    expect(paused.pauses).toEqual([{ from: D.wed }])
    expect(pauseFrom(paused, D.thu)).toEqual([{ from: D.wed }])
    expect(resumeOn(paused, D.fri)).toEqual([{ from: D.wed, to: D.thu }])
    expect(resumeOn(habit({ pauses: pauseFrom(h0, D.fri) }), D.fri)).toEqual([])
  })
})

describe('filterHabits', () => {
  const a = habit({ id: 'a', name: 'Read' })
  const b = habit({ id: 'b', name: 'Run', days: [1, 2] })
  const c = habit({ id: 'c', name: 'Stretch', pauses: [{ from: D.mon }] })
  const d = habit({ id: 'd', name: 'Old', archivedAt: D.mon })
  const all = [a, b, c, d]
  const base = { query: '', filter: 'all' as const, today: T, streakOf: (h: { id: string }) => (h.id === 'a' ? 5 : 0) }
  it('excludes archived always; all keeps paused', () => { expect(filterHabits(all, base).map((h) => h.id)).toEqual(['a', 'b', 'c']) })
  it('today = scheduled and not paused', () => { expect(filterHabits(all, { ...base, filter: 'today' }).map((h) => h.id)).toEqual(['a']) })
  it('streak needs 2+ and not paused', () => { expect(filterHabits(all, { ...base, filter: 'streak' }).map((h) => h.id)).toEqual(['a']) })
  it('paused shows only paused', () => { expect(filterHabits(all, { ...base, filter: 'paused' }).map((h) => h.id)).toEqual(['c']) })
  it('query combines with the filter, case-insensitively', () => {
    expect(filterHabits(all, { ...base, query: 'RE' }).map((h) => h.id)).toEqual(['a', 'c'])
    expect(filterHabits(all, { ...base, query: 'str', filter: 'paused' }).map((h) => h.id)).toEqual(['c'])
  })
  it('edit order ignores query and filter', () => { expect(filterHabits(all, { ...base, query: 'zzz', filter: 'paused', editOrder: true })).toHaveLength(3) })
})

describe('moveHabit', () => {
  it('swaps with the neighbour and stops at the ends', () => {
    expect(moveHabit(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(moveHabit(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    const same = ['a', 'b']
    expect(moveHabit(same, 'a', -1)).toBe(same)
    expect(moveHabit(same, 'b', 1)).toBe(same)
  })
})

describe('milestones', () => {
  it('badges come from the best streak; the caption points at the next one', () => {
    expect(reachedMilestones(7)).toEqual([3, 7])
    expect(nextMilestone(7, 2)).toEqual({ days: 14, togo: 12 })
    expect(milestoneCaption(7, 2)).toBe('Next badge: 14 days · 12 to go')
    expect(milestoneCaption(100, 100)).toBe('Every milestone reached')
  })
  it('celebrates only an increase onto a milestone', () => {
    expect(celebrationFor(2, 3)).toBe(3)
    expect(celebrationFor(3, 3)).toBeNull()
    expect(celebrationFor(4, 3)).toBeNull()
    expect(celebrationFor(5, 6)).toBeNull()
  })
  it('dedupes by run: toggling done keeps the same key for the same run', () => {
    const c = ctx(doneOn(D.wed, D.thu, D.fri))
    const start = runStart(habit(), c, T, 3)
    expect(start).toBe(D.wed)
    expect(celebrationKey('h1', 3, start)).toBe(`h1:3:${D.wed}`)
  })
  it('counts total done', () => { expect(totalDone(habit(), ctx(doneOn(D.wed, D.thu, D.fri)), T)).toBe(3) })
})

describe('heatmap and month grids', () => {
  it('is Monday-first, 12 columns, ends on the current week, hides the future', () => {
    const grid = buildHeatGrid(habit(), ctx(), T, 1, 12, 'en-US')
    expect(grid).toHaveLength(12)
    expect(grid[11].weekStart).toBe(D.mon)
    expect(grid[11].cells[4].key).toBe(D.fri)
    expect(grid[11].cells[5].state).toBe('fut')
    expect(grid[0].monthLabel).toBeTruthy()
    expect(grid.filter((col) => col.monthLabel).length).toBeGreaterThanOrEqual(3)
  })
  it('respects a Sunday week start', () => {
    expect(buildHeatGrid(habit(), ctx(), T, 0, 12)[11].weekStart).toBe('2026-11-29')
  })
  it('stays aligned across a DST change (US, early November 2026)', () => {
    const grid = buildHeatGrid(habit({ createdAt: '2026-01-01' }), ctx(), '2026-11-08', 1, 12)
    const keys = grid.flatMap((col) => col.cells.map((cell) => cell.key))
    expect(new Set(keys).size).toBe(keys.length)
    for (let i = 1; i < keys.length; i++) expect((Date.parse(`${keys[i]}T12:00:00Z`) - Date.parse(`${keys[i - 1]}T12:00:00Z`)) / 86_400_000).toBe(1)
  })
  it('month grid pads the first row and covers the month', () => {
    const m = buildMonthGrid(habit(), ctx(), T, 0, 1, 'en-US')
    expect(m.title).toBe('December 2026')
    expect(m.cells.filter(Boolean)).toHaveLength(31)
    expect(m.cells.slice(0, 1)).toEqual([null]) // Dec 1 2026 is a Tuesday, Monday-first -> one blank
    expect(buildMonthGrid(habit(), ctx(), T, -1, 1, 'en-US').title).toBe('November 2026')
  })
})

describe('seasons', () => {
  const s = { startsAt: '2026-12-05', endsAt: '2027-01-03' }
  it('computes the real day number and length', () => {
    expect(seasonLength(s)).toBe(30)
    expect(seasonDayNumber(s, '2026-12-05')).toBe(1)
    expect(seasonDayNumber(s, '2026-12-14')).toBe(10)
    expect(seasonDayNumber(s, '2027-02-01')).toBe(30)
  })
  it('ring offset shrinks as the season progresses', () => {
    expect(ringOffset(1, 30)).toBeCloseTo(163.4 * (1 - 1 / 30))
    expect(ringOffset(30, 30)).toBe(0)
  })
  it('status honours an early end', () => {
    const base = { id: 's', name: 'x', habitIds: [], ...s }
    expect(seasonStatus(base, '2026-12-06')).toBe('active')
    expect(seasonStatus({ ...base, endedAt: '2026-12-06', endsAt: '2026-12-06' }, '2026-12-06')).toBe('past')
    expect(seasonStatus(base, '2026-12-01')).toBe('upcoming')
    expect(seasonStatus(base, '2027-01-04')).toBe('past')
  })
  it('validates name then habits', () => {
    expect(validateSeasonDraft('  ', ['a'])).toBe('name')
    expect(validateSeasonDraft('x'.repeat(41), ['a'])).toBe('name')
    expect(validateSeasonDraft('Lent', [])).toBe('habits')
    expect(validateSeasonDraft('Lent', ['a'])).toBeNull()
  })
})
