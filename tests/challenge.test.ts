import { challengeDayState, challengeProgress, evaluateChallenge, habitProblem, isChallengeOpen } from '../src/domain/challenge'
import { challenge, D, dataWith, doneLogs, habit, skipLogs, span } from './helpers'

const a = habit({ id: 'a', name: 'Read' })
const b = habit({ id: 'b', name: 'Run', order: 1 })
const both = (extra = {}) => dataWith({ habits: [a, b], ...extra })
const two = (id = 'c1') => challenge({ id, habitIds: ['a', 'b'], length: 7 })
const bothDone = (...keys: string[]) => [...doneLogs('a', ...keys), ...doneLogs('b', ...keys)]

describe('challenge: completion', () => {
  it('completes on the final day, inclusive, with the exact date', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: '2026-11-24' })
    const d = dataWith({ habits: [a], logs: doneLogs('a', ...span('2026-11-24', '2026-11-30')) })
    expect(evaluateChallenge(c, d, '2026-11-30')).toEqual({ status: 'completed', date: '2026-11-30' })
    // Evaluated days later, the same date comes back.
    expect(evaluateChallenge(c, d, D.fri)).toEqual({ status: 'completed', date: '2026-11-30' })
  })
  it('is still active the day before the last day is finished', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: '2026-11-24' })
    const d = dataWith({ habits: [a], logs: doneLogs('a', ...span('2026-11-24', '2026-11-29')) })
    expect(evaluateChallenge(c, d, '2026-11-30')).toEqual({ status: 'active' })
    expect(challengeProgress(c, d, '2026-11-30')).toMatchObject({ count: 6, remaining: 1, dayNumber: 7, todayState: 'open' })
  })
  it('requires every habit of the set that is due', () => {
    const d = both({ logs: [...doneLogs('a', ...span('2026-11-24', '2026-11-30')), ...doneLogs('b', ...span('2026-11-24', '2026-11-29'))] })
    expect(evaluateChallenge(challenge({ length: 7, habitIds: ['a', 'b'], startsAt: '2026-11-24' }), d, '2026-11-30')).toEqual({ status: 'active' })
  })
  it('reports the whole progress for the goal line', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: '2026-11-28' })
    const d = dataWith({ habits: [a], logs: doneLogs('a', '2026-11-28', '2026-11-29') })
    const p = challengeProgress(c, d, '2026-11-30')
    expect(p.count).toBe(2)
    expect(p.fraction).toBeCloseTo(2 / 7)
    expect(p.days.map((x) => x.state)).toEqual(['done', 'done', 'open'])
  })
})

describe('challenge: a miss', () => {
  it('ends the attempt on the miss date, not the day it was noticed', () => {
    const c = challenge({ length: 30, habitIds: ['a'], startsAt: '2026-11-20' })
    const d = dataWith({ habits: [a], logs: doneLogs('a', ...span('2026-11-20', '2026-11-25'), '2026-11-27', '2026-11-28') })
    expect(evaluateChallenge(c, d, '2026-11-28')).toEqual({ status: 'ended', date: '2026-11-26', reason: 'missed' })
    expect(challengeProgress({ ...c, endedAt: '2026-11-26', endReason: 'missed' }, d, '2026-11-28').count).toBe(6)
  })
  it('never counts today as a miss while it is still open', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.fri })
    expect(evaluateChallenge(c, dataWith({ habits: [a] }), D.fri)).toEqual({ status: 'active' })
    expect(evaluateChallenge(c, dataWith({ habits: [a] }), D.sat)).toEqual({ status: 'ended', date: D.fri, reason: 'missed' })
  })
  it('lets one undone habit of the set end the day', () => {
    const c = challenge({ length: 7, habitIds: ['a', 'b'], startsAt: D.thu })
    const d = both({ logs: doneLogs('a', D.thu) })
    expect(evaluateChallenge(c, d, D.fri)).toEqual({ status: 'ended', date: D.thu, reason: 'missed' })
  })
  it('uses one miss only, whatever the habit allows', () => {
    const forgiving = habit({ id: 'a', allowedMisses: 2 })
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.wed })
    expect(evaluateChallenge(c, dataWith({ habits: [forgiving], logs: doneLogs('a', D.thu) }), D.fri)).toEqual({ status: 'ended', date: D.wed, reason: 'missed' })
  })
})

describe('challenge: days that do not count', () => {
  it('ignores unscheduled days and does not advance the count on them', () => {
    const mwf = habit({ id: 'a', days: [1, 3, 5] })
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.mon })
    const d = dataWith({ habits: [mwf], logs: doneLogs('a', D.mon, D.wed) })
    expect(challengeDayState(c, d, D.tue, D.thu)).toBe('rest')
    expect(evaluateChallenge(c, d, D.thu)).toEqual({ status: 'active' })
    expect(challengeProgress(c, d, D.thu)).toMatchObject({ count: 2, dayNumber: 2, todayState: 'rest' })
  })
  it('treats a day with nothing scheduled as a rest day', () => {
    const tue = habit({ id: 'a', days: [2] })
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.mon })
    const d = dataWith({ habits: [tue] })
    expect(challengeDayState(c, d, D.mon, D.mon)).toBe('rest')
    expect(challengeProgress(c, d, D.mon).count).toBe(0)
  })
  it('holds the clock for a skipped day', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.mon })
    const d = dataWith({ habits: [a], logs: [...doneLogs('a', D.mon), ...skipLogs('a', D.tue), ...doneLogs('a', D.wed)] })
    expect(challengeDayState(c, d, D.tue, D.thu)).toBe('frozen')
    expect(evaluateChallenge(c, d, D.thu)).toEqual({ status: 'active' })
    expect(challengeProgress(c, d, D.thu).count).toBe(2)
  })
  it('lets a skipped habit step aside while the others still count', () => {
    const c = two()
    const d = both({ logs: [...skipLogs('a', D.mon), ...doneLogs('b', D.mon)] })
    expect(challengeDayState({ ...c, startsAt: D.mon }, d, D.mon, D.tue)).toBe('done')
    expect(challengeDayState({ ...c, startsAt: D.mon }, both({ logs: skipLogs('a', D.mon) }), D.mon, D.tue)).toBe('missed')
  })
  it('freezes the clock during Pause, without a miss', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.mon })
    const d = dataWith({ habits: [a], logs: doneLogs('a', D.mon, D.fri), settings: { ...dataWith().settings, pause: { from: D.tue, to: D.thu } } })
    expect(challengeDayState(c, d, D.wed, D.fri)).toBe('paused')
    expect(evaluateChallenge(c, d, D.fri)).toEqual({ status: 'active' })
    expect(challengeProgress(c, d, D.fri).count).toBe(2)
  })
  it('resumes strictly after the Pause ends', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.mon })
    const d = dataWith({ habits: [a], logs: doneLogs('a', D.mon), settings: { ...dataWith().settings, pause: { from: D.tue, to: D.wed } } })
    expect(evaluateChallenge(c, d, D.sat)).toEqual({ status: 'ended', date: D.thu, reason: 'missed' })
  })
  it('does not start before the start date', () => {
    const c = challenge({ startsAt: D.sat })
    expect(evaluateChallenge(c, dataWith({ habits: [a] }), D.fri)).toEqual({ status: 'upcoming', startsAt: D.sat })
    expect(challengeProgress(c, dataWith({ habits: [a] }), D.fri)).toMatchObject({ count: 0, days: [], todayState: null })
  })
})

describe('challenge: Shield', () => {
  it('saves the day and the attempt continues', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.mon })
    const d = dataWith({ habits: [a], logs: doneLogs('a', D.mon, D.wed), shields: [{ habitId: 'a', date: D.tue }] })
    expect(challengeDayState(c, d, D.tue, D.thu)).toBe('saved')
    expect(evaluateChallenge(c, d, D.thu)).toEqual({ status: 'active' })
    expect(challengeProgress(c, d, D.thu).count).toBe(3)
  })
  it('only covers the habit it was placed on', () => {
    const c = { ...two(), startsAt: D.mon }
    const d = both({ logs: doneLogs('a', D.mon), shields: [{ habitId: 'a', date: D.mon }] })
    expect(challengeDayState(c, d, D.mon, D.tue)).toBe('missed')
  })
})

describe('challenge: weekly-target habits', () => {
  it('are never part of a day, even if a habit is edited into one later', () => {
    const weekly = habit({ id: 'b', weeklyTarget: 3, order: 1 })
    const c = challenge({ length: 7, habitIds: ['a', 'b'], startsAt: D.mon })
    const d = dataWith({ habits: [a, weekly], logs: doneLogs('a', D.mon, D.tue) })
    expect(challengeDayState(c, d, D.mon, D.wed)).toBe('done')
    expect(evaluateChallenge(c, d, D.wed)).toEqual({ status: 'active' })
  })
  it('explains why a habit cannot join', () => {
    expect(habitProblem(habit({ weeklyTarget: 3 }))).toBe('weekly-target')
    expect(habitProblem(habit({ archivedAt: D.thu }))).toBe('archived')
    expect(habitProblem(undefined)).toBe('missing')
    expect(habitProblem(habit())).toBeNull()
  })
})

describe('challenge: archiving habits', () => {
  it('keeps going on the remaining habits after one is archived', () => {
    const gone = habit({ id: 'b', order: 1, archivedAt: D.wed })
    const d = dataWith({ habits: [a, gone], logs: [...bothDone(D.mon, D.tue), ...doneLogs('a', D.wed)] })
    expect(evaluateChallenge({ ...two(), startsAt: D.mon }, d, D.wed)).toEqual({ status: 'active' })
  })
  it('does not rewrite earlier days when a habit leaves', () => {
    const gone = habit({ id: 'b', order: 1, archivedAt: D.wed })
    const d = dataWith({ habits: [a, gone], logs: [...doneLogs('a', D.mon, D.tue, D.wed), ...doneLogs('b', D.mon)] })
    // b was due and missed on Tuesday, before it was archived.
    expect(evaluateChallenge({ ...two(), startsAt: D.mon }, d, D.thu)).toEqual({ status: 'ended', date: D.tue, reason: 'missed' })
  })
  it('ends quietly on the day the last habit is archived', () => {
    const d = dataWith({ habits: [habit({ id: 'a', archivedAt: D.wed }), habit({ id: 'b', order: 1, archivedAt: D.tue })], logs: bothDone(D.mon, D.tue) })
    expect(evaluateChallenge({ ...two(), startsAt: D.mon }, d, D.fri)).toEqual({ status: 'ended', date: D.wed, reason: 'habits-removed' })
  })
})

describe('challenge: stored endings win', () => {
  const miss = challenge({ habitIds: ['a'], startsAt: D.mon, endedAt: D.tue, endReason: 'missed' })
  it('does not reopen an ended attempt when a day is backfilled', () => {
    const d = dataWith({ habits: [a], logs: doneLogs('a', D.mon, D.tue, D.wed, D.thu) })
    expect(evaluateChallenge(miss, d, D.fri)).toEqual({ status: 'ended', date: D.tue, reason: 'missed' })
    expect(isChallengeOpen(miss)).toBe(false)
  })
  it('returns a stopped attempt as stopped', () => {
    expect(evaluateChallenge(challenge({ endedAt: D.wed, endReason: 'stopped' }), dataWith({ habits: [a] }), D.fri)).toEqual({ status: 'ended', date: D.wed, reason: 'stopped' })
  })
  it('shows the day a person stopped as unfinished, not missed', () => {
    const c = challenge({ habitIds: ['a'], startsAt: D.mon, endedAt: D.tue, endReason: 'stopped' })
    const p = challengeProgress(c, dataWith({ habits: [a], logs: doneLogs('a', D.mon) }), D.fri)
    expect(p.days.map((x) => x.state)).toEqual(['done', 'open'])
    expect(p.count).toBe(1)
  })
  it('keeps the history of a finished attempt readable', () => {
    const c = challenge({ length: 7, habitIds: ['a'], startsAt: D.mon, completedAt: D.sun })
    const p = challengeProgress(c, dataWith({ habits: [a], logs: doneLogs('a', ...span(D.mon, D.sun)) }), '2026-12-20')
    expect(p).toMatchObject({ count: 7, fraction: 1, remaining: 0 })
    expect(p.days).toHaveLength(7)
  })
})
