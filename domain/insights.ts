import { addDays, weekStartKey } from './dates'
import { habitWindow, bestWeekday, lastCompletedWeekStart, weeklyRollup } from './progress'
import { isDone, isScheduled, type Ctx } from './schedule'
import { currentStreak } from './streak'
import { makeCtx } from './today'
import type { Data, DateKey, Habit } from './types'

/**
 * Pass 6 insights. Rules only, no AI. At most one per day, deterministic for a given day.
 * Wording lives in app/progress/insightCopy.ts. This file only decides what is true and worth saying.
 */
export type InsightId = 'near-record' | 'best-weekday' | 'improving' | 'slipping' | 'perfect-week'
export type Tone = 'positive' | 'negative'

export interface Insight {
  id: InsightId
  tone: Tone
  habitId?: string
  habitName?: string
  /** near-record: days to the best streak (0 = on it). */
  gap?: number
  streak?: number
  best?: number
  weekday?: number
  thisDone?: number
  thisTotal?: number
  prevDone?: number
  prevTotal?: number
  days?: number
}

/** What the screen remembers between visits. The insight is stored whole, so it stays stable for the day. */
export interface LastShown { date: DateKey; insight: Insight }

/** Ranked by value, highest first. */
const RANK: InsightId[] = ['near-record', 'best-weekday', 'improving', 'slipping', 'perfect-week']
const MILESTONES = new Set([7, 14, 21, 30, 50, 66, 100, 150, 200, 365])
const MIN_STREAK_FOR_RECORD = 7
const LOOKBACK = 400

const live = (h: Habit, today: DateKey) => !h.archivedAt && !(h.endsAt && h.endsAt < today)

export function seedOf(key: string): number {
  let n = 5381
  for (let i = 0; i < key.length; i++) n = ((n << 5) + n + key.charCodeAt(i)) >>> 0
  return n
}

/** Longest run of done scheduled days. Skips, shields, pauses and an unfinished today never break a run. */
export function longestStreak(h: Habit, ctx: Ctx, today: DateKey): number {
  if (h.weeklyTarget) return 0
  let best = 0
  let run = 0
  const start = addDays(today, -(LOOKBACK - 1))
  for (let key = start < h.createdAt ? h.createdAt : start; key <= today; key = addDays(key, 1)) {
    if (!isScheduled(h, key, ctx)) continue
    const log = ctx.log(h.id, key)
    if (isDone(h, log, key)) { run++; if (run > best) best = run } else if (log?.skipped || ctx.shielded(h.id, key) || key === today) continue
    else run = 0
  }
  return best
}

/**
 * True when this completion carries the habit past its best EARLIER run, once, on the day it happens.
 * Needs a real earlier run (3+ days), so a first streak is never "a new best". Weekly habits have no daily record.
 * `start` is the first day of the current run; `before` and `after` are the streak around the completion.
 */
export function passedBest(h: Habit, ctx: Ctx, start: DateKey, before: number, after: number): boolean {
  const prior = longestStreak(h, ctx, addDays(start, -1))
  return prior >= 3 && before <= prior && after > prior
}

function nearRecord(data: Data, today: DateKey, ctx: Ctx): Insight[] {
  const out: Insight[] = []
  for (const h of data.habits) {
    if (!live(h, today) || h.weeklyTarget || !h.trackStreak) continue
    const streak = currentStreak(h, ctx, today, data.settings.weekStart)
    if (streak < 3) continue
    const best = Math.max(longestStreak(h, ctx, today), streak)
    if (best < MIN_STREAK_FOR_RECORD) continue
    const gap = best - streak
    if (gap > 2) continue
    if (gap === 0 && !MILESTONES.has(streak)) continue
    out.push({ id: 'near-record', tone: 'positive', habitId: h.id, habitName: h.name, gap, streak, best })
  }
  return out.sort((a, b) => (b.best ?? 0) - (a.best ?? 0) || (a.gap ?? 0) - (b.gap ?? 0))
}

function weekdayInsight(data: Data, today: DateKey, ctx: Ctx): Insight[] {
  const first = data.habits.reduce<DateKey>((min, h) => (h.createdAt < min ? h.createdAt : min), today)
  if (first > addDays(today, -28)) return [] // needs at least 4 weeks of history
  const top = bestWeekday(data, today, ctx)
  return top ? [{ id: 'best-weekday', tone: 'positive', weekday: top.weekday }] : []
}

function weekOverWeek(data: Data, today: DateKey, ctx: Ctx): { improving: Insight[]; slipping: Insight[] } {
  const improving: (Insight & { delta: number })[] = []
  const slipping: (Insight & { delta: number })[] = []
  const thisFrom = addDays(today, -6)
  const prevFrom = addDays(today, -13)
  const prevTo = addDays(today, -7)
  for (const h of data.habits) {
    if (!live(h, today) || h.weeklyTarget) continue
    const now = habitWindow(h, ctx, thisFrom, today, today)
    const before = habitWindow(h, ctx, prevFrom, prevTo, today)
    if (now.eligible < 3 || before.eligible < 3) continue
    const a = now.done / now.eligible
    const b = before.done / before.eligible
    const base = { habitId: h.id, habitName: h.name, thisDone: now.done, thisTotal: now.eligible, prevDone: before.done, prevTotal: before.eligible }
    if (a - b >= 0.25 && a >= 0.6) improving.push({ id: 'improving', tone: 'positive', ...base, delta: a - b })
    else if (b >= 0.7 && b - a >= 0.3) slipping.push({ id: 'slipping', tone: 'negative', ...base, delta: b - a })
  }
  const clean = (list: (Insight & { delta: number })[]) => list.sort((x, y) => y.delta - x.delta).map(({ delta: _d, ...rest }) => rest)
  return { improving: clean(improving), slipping: clean(slipping) }
}

function perfectWeek(data: Data, today: DateKey, ctx: Ctx): Insight[] {
  const start = weekStartKey(today, data.settings.weekStart)
  if (today >= addDays(start, 3)) return [] // only the first days of the new week
  const w = weeklyRollup(data, lastCompletedWeekStart(today, data.settings.weekStart), today, ctx)
  return w.complete && w.rate === 100 && w.daysWithScore >= 4 ? [{ id: 'perfect-week', tone: 'positive', days: w.daysWithScore }] : []
}

/** A stored insight is only reusable while the habit it names is still there. */
function stillValid(i: Insight, data: Data, today: DateKey): boolean {
  if (!i.habitId) return true
  const h = data.habits.find((x) => x.id === i.habitId)
  return !!h && live(h, today)
}

/**
 * The one insight for today, or null when the data is too thin.
 * - Same day, same insight: whatever was shown today is returned again, unless its habit is gone.
 * - A negative insight is never shown right after another negative one.
 * - The same insight about the same habit is not shown on two days in a row.
 * - Within a rule, the date seeds which habit is picked, so a day is repeatable but days differ.
 */
export function pickInsight(data: Data, today: DateKey, lastShown?: LastShown | null, ctx: Ctx = makeCtx(data)): Insight | null {
  if (lastShown?.date === today && stillValid(lastShown.insight, data, today)) return lastShown.insight
  const wow = weekOverWeek(data, today, ctx)
  const byRule: Record<InsightId, Insight[]> = {
    'near-record': nearRecord(data, today, ctx),
    'best-weekday': weekdayInsight(data, today, ctx),
    improving: wow.improving,
    slipping: wow.slipping,
    'perfect-week': perfectWeek(data, today, ctx),
  }
  const last = lastShown?.insight
  const yesterday = lastShown?.date === addDays(today, -1)
  const seed = seedOf(today)
  for (const id of RANK) {
    let list = byRule[id]
    if (last?.tone === 'negative') list = list.filter((i) => i.tone !== 'negative')
    if (yesterday && last) list = list.filter((i) => !(i.id === last.id && i.habitId === last.habitId))
    if (!list.length) continue
    return list[seed % list.length]
  }
  return null
}

export const weekdayName = (weekday: number) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][weekday]
