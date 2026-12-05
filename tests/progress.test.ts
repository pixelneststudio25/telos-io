import { addDays, dow } from '../src/domain/dates'
import {
  bestWeekday, lastCompletedWeekStart, perfectDays, perHabitConsistency, rangeBounds, rangeStats, weeklyRollup,
} from '../src/domain/progress'
import { D, dataWith, doneLogs, habit, skipLogs, span } from './helpers'

const TODAY = D.fri // 2026-12-04, week starts Monday 2026-11-30

describe('rangeBounds', () => {
  it('uses rolling windows ending today', () => {
    const data = dataWith()
    expect(rangeBounds('week', data, TODAY)).toEqual({ from: '2026-11-28', to: TODAY })
    expect(rangeBounds('month', data, TODAY)).toEqual({ from: '2026-11-05', to: TODAY })
    expect(rangeBounds('quarter', data, TODAY)).toEqual({ from: '2026-09-06', to: TODAY })
  })

  it('"all" starts at the earliest habit', () => {
    const data = dataWith({ habits: [habit({ createdAt: '2026-10-10' }), habit({ id: 'h2', createdAt: '2026-11-20' })] })
    expect(rangeBounds('all', data, TODAY).from).toBe('2026-10-10')
    expect(rangeBounds('all', dataWith(), TODAY)).toEqual({ from: TODAY, to: TODAY })
  })
})

describe('rangeStats', () => {
  const h = habit({ createdAt: D.mon })

  it('scores finished days and leaves today\'s open habit out of the rate', () => {
    const data = dataWith({ habits: [h], logs: doneLogs('h1', D.mon, D.tue, D.thu) })
    const s = rangeStats(data, 'week', TODAY)
    expect(s).toMatchObject({ eligible: 4, completed: 3, eligibleDays: 4, rate: 75, perfectDays: 3 })
  })

  it('counts today once it is done, and a done today can be a perfect day', () => {
    const data = dataWith({ habits: [h], logs: doneLogs('h1', D.mon, D.tue, D.wed, D.thu, D.fri) })
    expect(rangeStats(data, 'week', TODAY)).toMatchObject({ eligible: 5, completed: 5, rate: 100, perfectDays: 5 })
  })

  it('shows the honest state (null rate) with fewer than 3 scored days', () => {
    const data = dataWith({ habits: [habit({ createdAt: D.wed })], logs: doneLogs('h1', D.wed, D.thu) })
    const s = rangeStats(data, 'week', TODAY)
    expect(s.eligibleDays).toBe(2)
    expect(s.rate).toBeNull()
  })

  it('excludes Pause days and skipped days, and counts a shield as done', () => {
    const data = dataWith({
      habits: [h],
      logs: [...doneLogs('h1', D.mon, D.thu), ...skipLogs('h1', D.tue)],
      shields: [{ habitId: 'h1', date: D.wed }],
      settings: { ...dataWith().settings, pause: { from: D.thu, to: D.thu } },
    })
    // Mon done, Tue skipped (out), Wed shielded (done), Thu paused (out), Fri open (out)
    expect(rangeStats(data, 'week', TODAY)).toMatchObject({ eligible: 2, completed: 2, eligibleDays: 2, rate: null, perfectDays: 2 })
  })

  it('a day is perfect only when every scored habit is done', () => {
    const h2 = habit({ id: 'h2', name: 'Walk', createdAt: D.mon })
    const data = dataWith({ habits: [h, h2], logs: [...doneLogs('h1', D.mon, D.tue, D.wed), ...doneLogs('h2', D.mon, D.wed)] })
    const s = rangeStats(data, 'week', TODAY)
    expect(s.perfectDays).toBe(2) // Mon and Wed. Tue missed Walk.
    expect(s.eligible).toBe(8) // Mon to Thu, two habits each. Friday (today) is still open.
  })

  it('keeps weekly-target habits out of the daily rate and scores complete weeks', () => {
    const wk = habit({ id: 'w1', createdAt: '2026-11-02', weeklyTarget: 2 })
    const data = dataWith({
      habits: [wk],
      logs: doneLogs('w1', '2026-11-09', '2026-11-10', '2026-11-16', '2026-11-23', '2026-11-24'),
    })
    const s = rangeStats(data, 'month', TODAY)
    expect(s.weekly).toEqual({ hit: 2, total: 3 }) // weeks of 11-09, 11-16, 11-23. 11-02 is before the range, 11-30 is current.
    expect(s.eligible).toBe(0)
    expect(s.rate).toBeNull()
  })

  it('reports best streak across live daily habits only', () => {
    const arch = habit({ id: 'a1', createdAt: '2026-11-01', archivedAt: D.thu })
    const data = dataWith({ habits: [h, arch], logs: [...doneLogs('h1', D.tue, D.wed, D.thu), ...doneLogs('a1', ...span('2026-11-01', D.wed))] })
    const s = rangeStats(data, 'month', TODAY)
    expect(s.bestStreak).toBe(3)
    expect(s.activeHabits).toBe(1)
  })
})

describe('perHabitConsistency', () => {
  it('sorts high to low, leaves thin data last, and omits habits with nothing scored', () => {
    const a = habit({ id: 'a', name: 'Alpha', createdAt: D.mon, order: 0 })
    const b = habit({ id: 'b', name: 'Beta', createdAt: D.mon, order: 1 })
    const young = habit({ id: 'y', name: 'Young', createdAt: D.thu, order: 2 })
    const future = habit({ id: 'f', name: 'Future', createdAt: D.sat, order: 3 })
    const data = dataWith({ habits: [a, b, young, future], logs: [...doneLogs('a', D.mon, D.tue, D.wed, D.thu), ...doneLogs('b', D.mon, D.tue), ...doneLogs('y', D.thu)] })
    const rows = perHabitConsistency(data, 'week', TODAY)
    expect(rows.map((r) => r.habit.id)).toEqual(['a', 'b', 'y'])
    expect(rows[0]).toMatchObject({ rate: 100, completed: 4, eligible: 4, unit: 'days' })
    expect(rows[1]).toMatchObject({ rate: 50 })
    expect(rows[2].rate).toBeNull() // one scored day is too thin
  })

  it('scores a weekly-target habit in weeks', () => {
    const wk = habit({ id: 'w1', createdAt: '2026-11-02', weeklyTarget: 2 })
    const data = dataWith({ habits: [wk], logs: doneLogs('w1', '2026-11-09', '2026-11-10', '2026-11-23', '2026-11-24') })
    const [row] = perHabitConsistency(data, 'month', TODAY)
    expect(row).toMatchObject({ unit: 'weeks', completed: 2, eligible: 3, rate: 67 })
  })
})

describe('perfectDays', () => {
  it('lists perfect dates in a window and never looks past today', () => {
    const data = dataWith({ habits: [habit({ createdAt: D.mon })], logs: doneLogs('h1', D.mon, D.wed) })
    expect(perfectDays(data, { from: D.mon, to: D.sun }, TODAY)).toEqual([D.mon, D.wed])
  })
})

describe('weeklyRollup', () => {
  const start = lastCompletedWeekStart(TODAY, 1)

  it('finds the last fully finished week', () => {
    expect(start).toBe('2026-11-23')
    expect(lastCompletedWeekStart(TODAY, 0)).toBe('2026-11-22')
  })

  it('summarizes a finished week with its best habit', () => {
    const a = habit({ id: 'a', name: 'Alpha', createdAt: '2026-11-01' })
    const b = habit({ id: 'b', name: 'Beta', createdAt: '2026-11-01', order: 1 })
    const week = span(start, addDays(start, 6))
    const data = dataWith({ habits: [a, b], logs: [...doneLogs('a', ...week), ...doneLogs('b', ...week.slice(0, 3))] })
    const r = weeklyRollup(data, start, TODAY)
    expect(r).toMatchObject({ from: start, to: '2026-11-29', complete: true, daysWithScore: 7, perfectDays: 3, completed: 10, eligible: 14, rate: 71 })
    expect(r.bestHabit).toMatchObject({ id: 'a', completed: 7, eligible: 7 })
  })

  it('marks the current week incomplete and never scores the future', () => {
    const data = dataWith({ habits: [habit({ createdAt: D.mon })], logs: doneLogs('h1', D.mon, D.tue, D.wed) })
    const r = weeklyRollup(data, D.mon, TODAY)
    expect(r.complete).toBe(false)
    expect(r).toMatchObject({ eligible: 4, completed: 3 }) // Mon to Wed done, Thu missed. Fri is open and the weekend is the future.
  })

  it('has no best habit when no habit has 2 scored days', () => {
    const data = dataWith({ habits: [habit({ createdAt: '2026-11-28' })], logs: [] })
    expect(weeklyRollup(data, start, TODAY).bestHabit).toBeNull()
  })
})

describe('bestWeekday', () => {
  const longHabit = habit({ createdAt: '2026-09-01' })
  const window = span('2026-10-05', '2026-11-29') // the 8 finished weeks before this one

  it('finds a clearly stronger weekday', () => {
    const mondays = window.filter((k) => dow(k) === 1)
    const data = dataWith({ habits: [longHabit], logs: doneLogs('h1', ...mondays) })
    expect(bestWeekday(data, TODAY)).toMatchObject({ weekday: 1, rate: 100 })
  })

  it('returns null when every weekday looks the same', () => {
    const data = dataWith({ habits: [longHabit], logs: doneLogs('h1', ...window) })
    expect(bestWeekday(data, TODAY)).toBeNull()
  })

  it('returns null on thin data', () => {
    const data = dataWith({ habits: [habit({ createdAt: '2026-11-25' })], logs: [] })
    expect(bestWeekday(data, TODAY)).toBeNull()
  })
})
