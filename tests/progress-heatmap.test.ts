import { describe, expect, it } from 'vitest'
import { dayDetail, HEATMAP_WEEKS, overallHeatmap } from '../src/domain/progress'
import { lastLiveIndex, monthLabels, neighbor, weekdayLabels } from '../src/app/progress/heatmapLayout'
import { D, dataWith, doneLogs, habit, skipLogs } from './helpers'

const TODAY = D.fri // Friday 2026-12-04, week starts Monday 2026-11-30
const A = habit({ id: 'a', name: 'Read', createdAt: '2026-11-01' })
const B = habit({ id: 'b', name: 'Run', createdAt: '2026-11-01', order: 1 })
const at = (cells: ReturnType<typeof overallHeatmap>, date: string) => cells.find((c) => c.date === date)!

describe('overallHeatmap', () => {
  it('returns 12 week columns that start on the week start and end with future days', () => {
    const cells = overallHeatmap(dataWith({ habits: [A] }), TODAY)
    expect(cells).toHaveLength(HEATMAP_WEEKS * 7)
    expect(cells[0].date).toBe('2026-09-14') // a Monday, 11 weeks before this week
    expect(cells[77].date).toBe(D.mon)
    expect(cells[81]).toMatchObject({ date: TODAY, today: true })
    expect(cells.slice(82).map((c) => c.state)).toEqual(['future', 'future'])
    expect(lastLiveIndex(cells)).toBe(81)
  })

  it('respects a Sunday week start', () => {
    const cells = overallHeatmap(dataWith({ habits: [A], settings: { weekStart: 0 } as never }), TODAY)
    expect(cells[0].date).toBe('2026-09-13') // a Sunday
    expect(cells[77].date).toBe('2026-11-29')
  })

  it('marks perfect, partial, empty and nothing-scheduled days', () => {
    const data = dataWith({ habits: [A, B], logs: [...doneLogs('a', D.mon, D.tue, D.wed, D.thu), ...doneLogs('b', D.wed, D.thu)] })
    const cells = overallHeatmap(data, TODAY)
    expect(at(cells, D.wed)).toMatchObject({ state: 'perfect', done: 2, total: 2 })
    expect(at(cells, D.thu)).toMatchObject({ state: 'perfect' })
    expect(at(cells, D.tue)).toMatchObject({ state: 'some', done: 1, total: 2, level: 2 })
    expect(at(cells, '2026-11-20')).toMatchObject({ state: 'some', done: 0, total: 2, level: 0 })
    expect(at(cells, '2026-10-20')).toMatchObject({ state: 'none', total: 0 }) // before either habit existed
  })

  it('keeps today out of perfect while something is still open', () => {
    const data = dataWith({ habits: [A, B], logs: doneLogs('a', TODAY) })
    expect(at(overallHeatmap(data, TODAY), TODAY)).toMatchObject({ state: 'some', done: 1, total: 2, today: true })
  })

  it('excludes skipped days and counts shields as done', () => {
    const data = dataWith({
      habits: [A, B], logs: [...doneLogs('a', D.thu, D.wed), ...skipLogs('b', D.thu)],
      shields: [{ habitId: 'b', date: D.wed }],
    })
    const cells = overallHeatmap(data, TODAY)
    expect(at(cells, D.thu)).toMatchObject({ state: 'perfect', total: 1 }) // the skip leaves the day
    expect(at(cells, D.wed)).toMatchObject({ state: 'perfect', done: 2, total: 2 }) // the shield saved it
  })

  it('leaves weekly-target habits and paused days out', () => {
    const weekly = habit({ id: 'w', weeklyTarget: 2, createdAt: '2026-11-01' })
    const data = dataWith({ habits: [A, weekly], logs: doneLogs('a', D.thu), settings: { pause: { from: D.tue, to: D.wed } } as never })
    const cells = overallHeatmap(data, TODAY)
    expect(at(cells, D.thu)).toMatchObject({ state: 'perfect', total: 1 })
    expect(at(cells, D.tue)).toMatchObject({ state: 'none' })
  })

  it('never invents a future day', () => {
    expect(overallHeatmap(dataWith({ habits: [A] }), TODAY).filter((c) => c.date > TODAY).every((c) => c.state === 'future' && c.total === 0)).toBe(true)
  })
})

describe('dayDetail', () => {
  it('reports the tally and calls today open', () => {
    const data = dataWith({ habits: [A, B], logs: doneLogs('a', TODAY) })
    expect(dayDetail(data, TODAY, TODAY)).toMatchObject({ done: 1, open: 1, total: 2, perfect: false, today: true })
  })

  it('flags a perfect past day', () => {
    const data = dataWith({ habits: [A], logs: doneLogs('a', D.thu) })
    expect(dayDetail(data, D.thu, TODAY)).toMatchObject({ done: 1, total: 1, perfect: true, today: false })
  })

  it('collects day notes and habit notes, trimmed and labeled', () => {
    const data = dataWith({
      habits: [A],
      notes: [{ date: D.thu, text: '  Slow start  ' }, { date: D.wed, text: 'other day' }, { date: D.thu, text: '   ' }],
      habitNotes: [
        { id: 'n2', habitId: 'a', date: D.thu, text: 'Finished chapter 3', createdAt: '2026-12-03T20:00:00', updatedAt: '2026-12-03T20:00:00' },
        { id: 'n1', habitId: 'a', date: D.thu, text: 'Morning pages', createdAt: '2026-12-03T08:00:00', updatedAt: '2026-12-03T08:00:00' },
        { id: 'n3', habitId: 'gone', date: D.thu, text: 'Orphan', createdAt: '2026-12-03T21:00:00', updatedAt: '2026-12-03T21:00:00' },
      ],
    })
    expect(dayDetail(data, D.thu, TODAY).notes).toEqual([
      { label: null, text: 'Slow start' },
      { label: 'Read', text: 'Morning pages' },
      { label: 'Read', text: 'Finished chapter 3' },
      { label: 'Habit note', text: 'Orphan' },
    ])
  })

  it('has no notes and zero total when nothing was scheduled', () => {
    expect(dayDetail(dataWith({ habits: [A] }), '2026-10-01', TODAY)).toMatchObject({ total: 0, notes: [] })
  })
})

describe('heatmap layout helpers', () => {
  const cells = overallHeatmap(dataWith({ habits: [A] }), TODAY)

  it('labels months where they change and never closer than 2 columns', () => {
    const labels = monthLabels(cells)
    expect(labels[0]).toEqual({ col: 0, label: 'Sep' })
    expect(labels.map((l) => l.label)).toEqual(['Sep', 'Oct', 'Nov', 'Dec'])
    expect(labels.every((l, i) => i === 0 || l.col - labels[i - 1].col >= 2)).toBe(true)
  })

  it('shows every other weekday label in week order', () => {
    expect(weekdayLabels(1)).toEqual(['Mon', null, 'Wed', null, 'Fri', null, 'Sun'])
    expect(weekdayLabels(0)).toEqual(['Sun', null, 'Tue', null, 'Thu', null, 'Sat'])
  })

  it('moves by week and by day, and never into the future or off the grid', () => {
    expect(neighbor(cells, 81, 'ArrowLeft')).toBe(74)
    expect(neighbor(cells, 81, 'ArrowUp')).toBe(80)
    expect(neighbor(cells, 81, 'ArrowDown')).toBeNull() // Saturday is the future
    expect(neighbor(cells, 81, 'ArrowRight')).toBeNull()
    expect(neighbor(cells, 0, 'ArrowLeft')).toBeNull()
    expect(neighbor(cells, 6, 'ArrowDown')).toBeNull() // does not wrap into the next week
    expect(neighbor(cells, 0, 'ArrowUp')).toBeNull()
    expect(neighbor(cells, 10, 'Home')).toBe(0)
    expect(neighbor(cells, 10, 'End')).toBe(81)
    expect(neighbor(cells, 10, 'x')).toBeNull()
  })
})
