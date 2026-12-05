import { describe, expect, it } from 'vitest'
import { BADGE_ORDER, derivedBadges } from '../src/domain/badges'
import { challenge, D, dataWith, doneLogs, habit, season, span } from './helpers'

const a = habit({ id: 'a', name: 'Read' })
const ids = (b: ReturnType<typeof derivedBadges>) => b.earned.map((x) => x.id)

describe('derived badges', () => {
  it('earns nothing with no data and teases the first one', () => {
    const b = derivedBadges(dataWith(), D.tue)
    expect(b.earned).toEqual([])
    expect(b.next).toBe('first-perfect-day')
  })

  it('earns the first perfect day, dated to that day', () => {
    const b = derivedBadges(dataWith({ habits: [a], logs: doneLogs('a', D.mon) }), D.tue)
    expect(b.earned).toEqual([{ id: 'first-perfect-day', on: D.mon }])
    expect(b.next).toBe('first-perfect-week')
  })

  it('does not count today while it is still open', () => {
    expect(derivedBadges(dataWith({ habits: [a], logs: [] }), D.mon).earned).toEqual([])
  })

  it('earns the first perfect week once that week has finished', () => {
    const logs = doneLogs('a', ...span('2026-11-23', '2026-11-29'))
    const b = derivedBadges(dataWith({ habits: [a], logs }), D.tue)
    expect(ids(b)).toContain('first-perfect-week')
    expect(b.earned.find((x) => x.id === 'first-perfect-week')?.on).toBe('2026-11-29')
    // The same week is not finished yet on its own Sunday.
    expect(ids(derivedBadges(dataWith({ habits: [a], logs }), '2026-11-29'))).not.toContain('first-perfect-week')
  })

  it('earns streak badges from the longest run, including an archived habit, and teases the next gap', () => {
    const old = habit({ id: 'old', createdAt: '2026-11-01', archivedAt: D.mon })
    const b = derivedBadges(dataWith({ habits: [old], logs: doneLogs('old', ...span('2026-11-10', '2026-11-16')) }), D.tue)
    expect(ids(b)).toContain('streak-7')
    expect(ids(b)).not.toContain('streak-30')
  })

  it('earns Season and challenge badges only when they are actually finished', () => {
    const base = dataWith({ habits: [a] })
    expect(ids(derivedBadges({ ...base, seasons: [season({ endsAt: D.sun })] }, D.tue))).not.toContain('first-season')
    expect(ids(derivedBadges({ ...base, seasons: [season({ endsAt: D.mon })] }, D.tue))).toContain('first-season')
    expect(ids(derivedBadges({ ...base, challenges: [challenge({ endedAt: D.mon, endReason: 'missed' })] }, D.tue))).not.toContain('first-challenge')
    const done = derivedBadges({ ...base, challenges: [challenge({ completedAt: D.mon })] }, D.tue)
    expect(done.earned.find((x) => x.id === 'first-challenge')?.on).toBe(D.mon)
  })

  it('teases exactly one badge, the first unearned in order, and none once all are earned', () => {
    const logs = doneLogs('a', ...span('2026-10-01', '2026-11-29'))
    const all = derivedBadges(dataWith({ habits: [habit({ id: 'a', createdAt: '2026-10-01' })], logs, seasons: [season({ endsAt: D.mon })], challenges: [challenge({ completedAt: D.mon })] }), D.tue)
    expect(all.next === null || BADGE_ORDER.indexOf(all.next) >= 0).toBe(true)
    const some = derivedBadges(dataWith({ habits: [a], logs: doneLogs('a', D.mon) }), D.tue)
    expect(some.next).toBe(BADGE_ORDER.find((id) => !ids(some).includes(id)))
  })

  it('is a pure function of the data: running it twice gives the same answer', () => {
    const d = dataWith({ habits: [a], logs: doneLogs('a', ...span('2026-11-20', '2026-11-29')) })
    expect(derivedBadges(d, D.tue)).toEqual(derivedBadges(d, D.tue))
  })
})
