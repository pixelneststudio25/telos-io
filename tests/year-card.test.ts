import { describe, expect, it } from 'vitest'
import { yearStats } from '../src/domain/progress'
import { makeCtx } from '../src/domain/today'
import { drawMilestoneCard, drawYearCard, fitText, gridSpot } from '../src/lib/shareCard'
import { D, dataWith, doneLogs, habit, span } from './helpers'

const TODAY = D.fri // 2026-12-04

describe('yearStats', () => {
  const h = habit({ id: 'h1', name: 'Read', createdAt: '2026-11-01' })
  const logs = doneLogs('h1', ...span('2026-11-02', '2026-11-08'), ...span('2026-11-10', '2026-11-12'))
  const s = yearStats(dataWith({ habits: [h], logs }), 2026, TODAY, makeCtx(dataWith({ habits: [h], logs })))

  it('counts done days, active days and the best run inside the year', () => {
    expect(s.completed).toBe(10)
    expect(s.activeDays).toBe(10)
    expect(s.bestStreak).toBe(7)
    expect(s.topHabit).toEqual({ name: 'Read', days: 10 })
  })

  it('starts at the first habit, ends today, and marks days by level', () => {
    expect(s.from).toBe('2026-11-01')
    expect(s.to).toBe(TODAY)
    expect(s.levels['2026-11-03']).toBe(2)
    expect(s.levels['2026-11-09']).toBe(0)
    expect(s.levels['2026-10-30']).toBeUndefined()
  })

  it('is empty for a year that has not started and for no habits', () => {
    expect(yearStats(dataWith({ habits: [h], logs }), 2027, TODAY).completed).toBe(0)
    expect(yearStats(dataWith(), 2026, TODAY)).toMatchObject({ completed: 0, activeDays: 0, topHabit: null })
  })
})

describe('share card drawing', () => {
  const calls: string[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_t, p: string) => {
      if (p === 'measureText') return (s: string) => ({ width: s.length * 10 })
      if (p === 'createRadialGradient') return () => ({ addColorStop: () => {} })
      return (...a: unknown[]) => { calls.push(`${p}:${a[0] ?? ''}`) }
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D

  it('draws the year card without the habit name by default', () => {
    calls.length = 0
    const s = yearStats(dataWith({ habits: [habit({ id: 'h1', name: 'Secret habit', createdAt: '2026-11-01' })], logs: doneLogs('h1', ...span('2026-11-02', '2026-11-09')) }), 2026, TODAY)
    drawYearCard(ctx, s, { showName: false, weekStart: 1, today: TODAY })
    expect(calls.some((c) => c.includes('Secret habit'))).toBe(false)
    expect(calls.some((c) => c.startsWith('fillText:2026'))).toBe(true)
    calls.length = 0
    drawYearCard(ctx, s, { showName: true, weekStart: 1, today: TODAY })
    expect(calls.some((c) => c.includes('Secret habit'))).toBe(true)
  })

  it('draws the milestone card', () => {
    calls.length = 0
    drawMilestoneCard(ctx, 30, 'A month of showing up.')
    expect(calls).toContain('fillText:30')
  })

  it('shortens long text to fit', () => {
    const m = { measureText: (s: string) => ({ width: s.length * 10 }) as TextMetrics }
    expect(fitText(m, 'short', 100)).toBe('short')
    expect(fitText(m, 'a very long habit name indeed', 100).endsWith('…')).toBe(true)
    expect(fitText(m, 'a very long habit name indeed', 100).length).toBeLessThanOrEqual(10)
  })

  it('places days in a week grid that follows the week start', () => {
    // 2026-01-01 is a Thursday
    expect(gridSpot('2026-01-01', '2026-01-01', 1)).toEqual({ col: 0, row: 3 })
    expect(gridSpot('2026-01-01', '2026-01-05', 1)).toEqual({ col: 1, row: 0 })
    expect(gridSpot('2026-01-01', '2026-01-01', 0)).toEqual({ col: 0, row: 4 })
  })
})
