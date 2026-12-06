import { describe, expect, it } from 'vitest'
import { passedBest } from '../src/domain/insights'
import { makeCtx } from '../src/domain/today'
import { D, dataWith, doneLogs, habit, span } from './helpers'

const h = habit({ createdAt: '2026-11-01' })
// An earlier best run of 12 days (Nov 1 to 12), a gap, then a current run that starts Nov 22.
const ctxFor = (priorLogs: string[]) => makeCtx(dataWith({ habits: [h], logs: doneLogs('h1', ...priorLogs, ...span('2026-11-22', D.fri)) }))
const prior12 = span('2026-11-01', '2026-11-12')

describe('passedBest', () => {
  it('is true on the day the current run goes past the earlier best, and only that day', () => {
    const c = ctxFor(prior12)
    expect(passedBest(h, c, '2026-11-22', 12, 13)).toBe(true)
    expect(passedBest(h, c, '2026-11-22', 11, 12)).toBe(false) // ties are not a new best
    expect(passedBest(h, c, '2026-11-22', 13, 14)).toBe(false) // already past it yesterday
  })

  it('does not count a first streak, since there is no earlier run to beat', () => {
    const c = ctxFor([])
    expect(passedBest(h, c, '2026-11-22', 12, 13)).toBe(false)
  })

  it('ignores earlier runs shorter than 3 days', () => {
    const c = ctxFor(['2026-11-01', '2026-11-02'])
    expect(passedBest(h, c, '2026-11-22', 2, 3)).toBe(false)
  })

  it('is false for weekly-target habits', () => {
    const w = habit({ createdAt: '2026-11-01', weeklyTarget: 3 })
    expect(passedBest(w, makeCtx(dataWith({ habits: [w] })), '2026-11-22', 12, 13)).toBe(false)
  })
})
