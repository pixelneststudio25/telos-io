import { describe, expect, it } from 'vitest'
import { longestStreak, pickInsight, seedOf, type Insight, type LastShown } from '../src/domain/insights'
import { makeCtx } from '../src/domain/today'
import { insightText, recapRange, recapSentence } from '../src/app/progress/insightCopy'
import { weeklyRollup } from '../src/domain/progress'
import { D, dataWith, doneLogs, habit, span } from './helpers'

const TODAY = D.fri // Friday 2026-12-04
const last = (insight: Insight, date: string): LastShown => ({ date, insight })

describe('longestStreak', () => {
  it('finds the longest run and is not broken by skips, shields or an unfinished today', () => {
    const h = habit({ createdAt: '2026-11-01' })
    const logs = [...doneLogs('h1', ...span('2026-11-02', '2026-11-06')), { habitId: 'h1', date: '2026-11-07', done: false, skipped: true }, ...doneLogs('h1', ...span('2026-11-08', '2026-11-10'))]
    expect(longestStreak(h, makeCtx(dataWith({ habits: [h], logs })), TODAY)).toBe(8)
  })

  it('is zero for weekly-target habits', () => {
    const h = habit({ weeklyTarget: 3 })
    expect(longestStreak(h, makeCtx(dataWith({ habits: [h] })), TODAY)).toBe(0)
  })
})

describe('near-record', () => {
  const h = habit({ createdAt: '2026-11-01' })
  const since = (createdAt: string) => habit({ createdAt })
  it('notices a streak two days short of the best', () => {
    // best 12 (Nov 1 to 12), a gap, then a run of 10 ending today
    const logs = doneLogs('h1', ...span('2026-11-01', '2026-11-12'), ...span('2026-11-25', TODAY))
    expect(pickInsight(dataWith({ habits: [h], logs }), TODAY)).toMatchObject({ id: 'near-record', tone: 'positive', gap: 2, streak: 10, best: 12 })
  })

  it('celebrates a record only at milestones, so it is not said every day', () => {
    const at14 = dataWith({ habits: [since('2026-11-21')], logs: doneLogs('h1', ...span('2026-11-21', TODAY)) })
    expect(pickInsight(at14, TODAY)).toMatchObject({ id: 'near-record', gap: 0, streak: 14 })
    const at13 = dataWith({ habits: [since('2026-11-22')], logs: doneLogs('h1', ...span('2026-11-22', TODAY)) })
    expect(pickInsight(at13, TODAY)).toBeNull()
  })

  it('ignores short streaks and habits that do not track streaks', () => {
    const short = dataWith({ habits: [since('2026-12-01')], logs: doneLogs('h1', ...span('2026-12-01', TODAY)) })
    expect(pickInsight(short, TODAY)).toBeNull()
    const off = habit({ createdAt: '2026-11-21', trackStreak: false })
    expect(pickInsight(dataWith({ habits: [off], logs: doneLogs('h1', ...span('2026-11-21', TODAY)) }), TODAY)).toBeNull()
  })
})

describe('best weekday', () => {
  const long = habit({ createdAt: '2026-09-01' })
  const mondays = span('2026-10-05', '2026-11-29').filter((k) => new Date(`${k}T12:00:00`).getDay() === 1)

  it('names a clearly stronger weekday', () => {
    expect(pickInsight(dataWith({ habits: [long], logs: doneLogs('h1', ...mondays) }), TODAY)).toMatchObject({ id: 'best-weekday', weekday: 1 })
    expect(insightText({ id: 'best-weekday', tone: 'positive', weekday: 1 })).toBe('Mondays are your strongest days lately.')
  })

  it('stays quiet with under four weeks of history', () => {
    const fresh = habit({ createdAt: '2026-11-20' })
    expect(pickInsight(dataWith({ habits: [fresh], logs: doneLogs('h1', '2026-11-23') }), TODAY)).toBeNull()
  })
})

describe('week over week', () => {
  const h = habit({ createdAt: '2026-11-14' }) // under 4 weeks old, so the weekday rule stays quiet
  const improving = () => dataWith({ habits: [h], logs: doneLogs('h1', '2026-11-21', '2026-11-22', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-03') })
  const slipping = () => dataWith({ habits: [h], logs: doneLogs('h1', ...span('2026-11-21', '2026-11-26'), '2026-11-29', '2026-12-01') })

  it('notices a habit picking up, with the counts', () => {
    expect(pickInsight(improving(), TODAY)).toMatchObject({ id: 'improving', tone: 'positive', habitId: 'h1', thisDone: 5, thisTotal: 6, prevDone: 2, prevTotal: 7 })
  })

  it('notices a slip and phrases it as an invitation', () => {
    const i = pickInsight(slipping(), TODAY)!
    expect(i).toMatchObject({ id: 'slipping', tone: 'negative' })
    expect(insightText(i)).toMatch(/quieter this week/)
  })

  it('never shows a negative insight right after another negative one', () => {
    const prev = last({ id: 'slipping', tone: 'negative', habitId: 'other' }, '2026-12-03')
    expect(pickInsight(slipping(), TODAY, prev)).toBeNull()
    expect(pickInsight(slipping(), TODAY, last({ id: 'slipping', tone: 'negative', habitId: 'other' }, '2026-11-20'))).toBeNull() // however long ago
    expect(pickInsight(slipping(), TODAY, last({ id: 'improving', tone: 'positive', habitId: 'other' }, '2026-12-03'))).toMatchObject({ id: 'slipping' })
  })

  it('does not repeat the same insight about the same habit on consecutive days', () => {
    const first = pickInsight(improving(), TODAY)!
    expect(pickInsight(improving(), '2026-12-05', last(first, TODAY))).toBeNull()
    expect(pickInsight(improving(), TODAY, last(first, '2026-12-02'))).toMatchObject({ id: 'improving' })
  })

  it('needs enough days in both weeks', () => {
    const thin = dataWith({ habits: [habit({ createdAt: '2026-12-01' })], logs: doneLogs('h1', '2026-12-01', '2026-12-02') })
    expect(pickInsight(thin, TODAY)).toBeNull()
  })
})

describe('perfect week', () => {
  const weekdays = habit({ createdAt: '2026-11-23', days: [1, 2, 3, 4, 5] })
  const data = () => dataWith({ habits: [weekdays], logs: doneLogs('h1', ...span('2026-11-23', '2026-11-27')) })

  it('shows in the first days of the new week only', () => {
    expect(pickInsight(data(), D.mon)).toMatchObject({ id: 'perfect-week' })
    expect(pickInsight(data(), D.thu)?.id).not.toBe('perfect-week')
  })

  it('is not offered for a week that was not perfect', () => {
    const d = dataWith({ habits: [weekdays], logs: doneLogs('h1', ...span('2026-11-23', '2026-11-26')) })
    expect(pickInsight(d, D.mon)).toBeNull()
  })
})

describe('one a day, repeatable', () => {
  const a = habit({ id: 'a', name: 'Read', createdAt: '2026-11-14' })
  const b = habit({ id: 'b', name: 'Run', createdAt: '2026-11-14', order: 1 })
  const two = () => dataWith({ habits: [a, b], logs: [...doneLogs('a', '2026-11-21', '2026-11-22', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-03'), ...doneLogs('b', '2026-11-21', '2026-11-22', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-03')] })

  it('gives the same answer for the same day and picks one of the candidates', () => {
    const x = pickInsight(two(), TODAY)!
    expect(pickInsight(two(), TODAY)).toEqual(x)
    expect(['a', 'b']).toContain(x.habitId)
    expect(seedOf(TODAY)).toBe(seedOf(TODAY))
    expect(seedOf(TODAY)).not.toBe(seedOf('2026-12-05'))
  })

  it('returns what was already shown today, even if the data moves on', () => {
    const shown = last({ id: 'best-weekday', tone: 'positive', weekday: 2 }, TODAY)
    expect(pickInsight(two(), TODAY, shown)).toBe(shown.insight)
  })

  it('drops a stored insight whose habit is gone or archived', () => {
    const stale = last({ id: 'improving', tone: 'positive', habitId: 'gone', habitName: 'Gone' }, TODAY)
    expect(pickInsight(two(), TODAY, stale)?.habitId).not.toBe('gone')
    const archived = dataWith({ habits: [{ ...a, archivedAt: '2026-12-02' }] })
    expect(pickInsight(archived, TODAY, last({ id: 'improving', tone: 'positive', habitId: 'a', habitName: 'Read' }, TODAY))).toBeNull()
  })

  it('is empty with no habits', () => {
    expect(pickInsight(dataWith(), TODAY)).toBeNull()
  })
})

describe('tone', () => {
  const ids: Insight[] = [
    { id: 'near-record', tone: 'positive', habitName: 'Read', gap: 0, streak: 14, best: 14 },
    { id: 'near-record', tone: 'positive', habitName: 'Read', gap: 1, streak: 9, best: 10 },
    { id: 'near-record', tone: 'positive', habitName: 'Read', gap: 2, streak: 8, best: 10 },
    { id: 'best-weekday', tone: 'positive', weekday: 3 },
    { id: 'improving', tone: 'positive', habitName: 'Read', thisDone: 5, thisTotal: 6, prevDone: 3, prevTotal: 7 },
    { id: 'slipping', tone: 'negative', habitName: 'Read' },
    { id: 'perfect-week', tone: 'positive', days: 5 },
  ]
  it('never uses a harsh word', () => {
    const all = ids.map(insightText).join(' ')
    expect(all).not.toMatch(/fail|lazy|bad|behind|worst|miss|broke|lost|slack/i)
  })
  it('recap sentences are calm for every band', () => {
    const base = { from: '2026-11-23', to: '2026-11-29', complete: true, daysWithScore: 5, perfectDays: 0, completed: 0, eligible: 0, bestHabit: null }
    const all = [null, 100, 80, 50, 10].map((rate) => recapSentence({ ...base, rate })).join(' ')
    expect(all).not.toMatch(/fail|lazy|bad|behind|worst|miss/i)
  })
})

describe('recap range label', () => {
  it('collapses a week inside one month and spells out one that spans two', () => {
    expect(recapRange({ from: '2026-11-23', to: '2026-11-29' })).toMatch(/Nov 23 . 29/)
    expect(recapRange({ from: '2026-11-30', to: '2026-12-06' })).toMatch(/Nov 30 . Dec 6/)
  })
  it('matches the rollup it describes', () => {
    const w = weeklyRollup(dataWith({ habits: [habit({ createdAt: '2026-11-01' })], logs: doneLogs('h1', '2026-11-23') }), '2026-11-23', TODAY)
    expect(w).toMatchObject({ complete: true, completed: 1, eligible: 7 })
  })
})
