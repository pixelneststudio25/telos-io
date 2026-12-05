import { addDays } from './dates'
import { isDone, isScheduled, type Ctx } from './schedule'
import { makeCtx } from './today'
import type { Challenge, ChallengeEndReason, Data, DateKey, Habit } from './types'

export const CHALLENGE_LENGTHS = [7, 30, 66] as const

/**
 * How one calendar day counts toward a challenge.
 * - done / saved: the day advances the count (saved = a Shield covered a habit).
 * - open: today, not finished yet. Never a miss while the day is still running.
 * - missed: a past day with a scheduled habit left undone. It ends the attempt.
 * - rest / paused / frozen: nothing to do, or the clock is held. The count does not move.
 * - future: not reached yet.
 */
export type ChallengeDayState = 'future' | 'open' | 'done' | 'saved' | 'missed' | 'rest' | 'paused' | 'frozen'

export const advances = (s: ChallengeDayState): boolean => s === 'done' || s === 'saved'

export type ChallengeStatus =
  | { status: 'upcoming'; startsAt: DateKey }
  | { status: 'active' }
  | { status: 'ended'; date: DateKey; reason: ChallengeEndReason }
  | { status: 'completed'; date: DateKey }

export interface ChallengeProgress {
  /** Days that advanced the count so far. */
  count: number
  length: number
  remaining: number
  /** 0 to 1, for the goal line. */
  fraction: number
  /** "Day N of L": today's number while today is still open, otherwise the days completed. */
  dayNumber: number
  todayState: ChallengeDayState | null
  /** Every evaluated day from the start, in order, for the segmented goal line and the attempt history. */
  days: { key: DateKey; state: ChallengeDayState }[]
}

/** A challenge that has neither ended nor been completed. It may still be upcoming. */
export const isChallengeOpen = (c: Challenge): boolean => !c.endedAt && !c.completedAt

/** Why a habit cannot be in a challenge, or null when it can. */
export function habitProblem(h: Habit | undefined): 'missing' | 'archived' | 'weekly-target' | null {
  if (!h) return 'missing'
  if (h.archivedAt) return 'archived'
  if (h.weeklyTarget) return 'weekly-target'
  return null
}

/**
 * The truth for a single day. Built only on isScheduled, isDone and the shared Ctx (pause, shields),
 * so Today and challenges can never disagree about whether a habit was due or done.
 * Weekly-target habits are ignored here: they have no "due today".
 */
export function challengeDayState(challenge: Challenge, data: Data, key: DateKey, today: DateKey, ctx: Ctx = makeCtx(data)): ChallengeDayState {
  if (key > today) return 'future'
  if (ctx.paused(key)) return 'paused'
  const due = challenge.habitIds
    .map((id) => data.habits.find((h) => h.id === id))
    .filter((h): h is Habit => !!h && !h.weeklyTarget && isScheduled(h, key, ctx))
  if (!due.length) return 'rest'
  // Skipped habits hold the clock for themselves. If everything due was skipped, the whole day is held.
  const counted = due.filter((h) => !ctx.log(h.id, key)?.skipped || isDone(h, ctx.log(h.id, key), key))
  if (!counted.length) return 'frozen'
  const done = (h: Habit) => isDone(h, ctx.log(h.id, key), key)
  const covered = (h: Habit) => !done(h) && ctx.shielded(h.id, key)
  if (counted.every((h) => done(h) || covered(h))) return counted.some(covered) ? 'saved' : 'done'
  return key === today ? 'open' : 'missed'
}

interface Walk {
  days: ChallengeProgress['days']
  count: number
  result: Exclude<ChallengeStatus, { status: 'upcoming' } | { status: 'active' }> | null
}

/** Walks day by day from the start. With `detect`, stops at the first miss, the last habit leaving, or the final day. */
function walk(c: Challenge, data: Data, until: DateKey, detect: boolean, today: DateKey): Walk {
  const ctx = makeCtx(data)
  const habits = new Map(data.habits.map((h) => [h.id, h]))
  const days: Walk['days'] = []
  let count = 0
  for (let key = c.startsAt; key <= until; key = addDays(key, 1)) {
    if (detect) {
      const live = c.habitIds.some((id) => { const h = habits.get(id); return !!h && !(h.archivedAt && key >= h.archivedAt) })
      // The day the last habit is archived is the day the attempt quietly ends.
      if (!live) return { days, count, result: { status: 'ended', date: key, reason: 'habits-removed' } }
    }
    const state = challengeDayState(c, data, key, today, ctx)
    days.push({ key, state })
    if (detect && state === 'missed') return { days, count, result: { status: 'ended', date: key, reason: 'missed' } }
    if (advances(state)) {
      count++
      // The final day is inclusive: the day that reaches the length is the completion date.
      if (detect && count >= c.length) return { days, count, result: { status: 'completed', date: key } }
    }
  }
  return { days, count, result: null }
}

/**
 * Where a challenge stands on `today`. A stored ending or completion always wins, so backfilling a day later
 * can never reopen an attempt that has already ended.
 */
export function evaluateChallenge(c: Challenge, data: Data, today: DateKey): ChallengeStatus {
  if (c.completedAt) return { status: 'completed', date: c.completedAt }
  if (c.endedAt) return { status: 'ended', date: c.endedAt, reason: c.endReason ?? 'stopped' }
  if (c.startsAt > today) return { status: 'upcoming', startsAt: c.startsAt }
  return walk(c, data, today, true, today).result ?? { status: 'active' }
}

/** Counts and per-day states for the detail screen, goal line and Today card. Works for open and finished attempts. */
export function challengeProgress(c: Challenge, data: Data, today: DateKey): ChallengeProgress {
  const stored = c.completedAt ?? c.endedAt
  const until = stored && stored < today ? stored : today
  const w = walk(c, data, until, !stored, today)
  // The day a person stopped was simply unfinished, not a miss.
  if (c.endReason === 'stopped' && w.days.length && w.days[w.days.length - 1].key === c.endedAt && w.days[w.days.length - 1].state === 'missed') w.days[w.days.length - 1].state = 'open'
  const count = Math.min(w.count, c.length)
  const todayState = w.days.length && w.days[w.days.length - 1].key === today ? w.days[w.days.length - 1].state : null
  return {
    count, length: c.length, remaining: Math.max(0, c.length - count), fraction: c.length ? count / c.length : 0,
    dayNumber: Math.min(c.length, count + (todayState === 'open' ? 1 : 0)),
    todayState, days: w.days,
  }
}
