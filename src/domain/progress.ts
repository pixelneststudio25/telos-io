import { addDays, dow, weekStartKey } from './dates'
import { isDone, isScheduled, type Ctx } from './schedule'
import { currentStreak } from './streak'
import { makeCtx } from './today'
import type { Data, DateKey, Habit } from './types'

/**
 * Pass 6 progress domain. Pure functions only.
 *
 * Truth rules (shared with Today and habit detail):
 *  - A habit-day counts only when `isScheduled` says so (Pause, archive, end date and createdAt already handled there).
 *  - Done = `isDone`. A shield saves the day (counts as done). A skip is excluded from both sides.
 *  - Today's open habits are not misses: the day is not over, so they are left out of the rate.
 *  - Weekly-target habits never enter the daily rate. They are scored by complete eligible weeks, like habit detail.
 */

export type RangeKey = 'week' | 'month' | 'quarter' | 'all'
/** Rolling windows ending today. A rolling week stays meaningful on a Monday, a calendar week would not. */
export const RANGE_DAYS: Record<Exclude<RangeKey, 'all'>, number> = { week: 7, month: 30, quarter: 90 }
/** Below this many days with something to score, Progress shows the honest first-week state instead of a percentage. */
export const MIN_ELIGIBLE_DAYS = 3
/** Habit detail thresholds, repeated here so both screens agree. */
export const MIN_HABIT_DAYS = 3
export const MIN_HABIT_WEEKS = 2
const MAX_SPAN = 3660

export interface Bounds { from: DateKey; to: DateKey }

export function rangeBounds(range: RangeKey, data: Data, today: DateKey): Bounds {
  if (range !== 'all') return { from: addDays(today, -(RANGE_DAYS[range] - 1)), to: today }
  const first = data.habits.reduce<DateKey>((min, h) => (h.createdAt < min ? h.createdAt : min), today)
  const floor = addDays(today, -(MAX_SPAN - 1))
  return { from: first < floor ? floor : first, to: today }
}

type Entry = 'done' | 'missed' | 'open' | 'excluded'

/** One daily habit on one day. null = nothing to score (unscheduled, paused or weekly-target). */
function entryOn(h: Habit, ctx: Ctx, key: DateKey, today: DateKey): Entry | null {
  if (h.weeklyTarget) return null
  if (!isScheduled(h, key, ctx)) return null
  const log = ctx.log(h.id, key)
  if (isDone(h, log, key)) return 'done'
  if (log?.skipped) return 'excluded'
  if (ctx.shielded(h.id, key)) return 'done'
  return key >= today ? 'open' : 'missed'
}

export interface DayTally { date: DateKey; done: number; missed: number; open: number }

function tallyDay(habits: Habit[], ctx: Ctx, key: DateKey, today: DateKey): DayTally {
  const t: DayTally = { date: key, done: 0, missed: 0, open: 0 }
  for (const h of habits) {
    const e = entryOn(h, ctx, key, today)
    if (e === 'done') t.done++
    else if (e === 'missed') t.missed++
    else if (e === 'open') t.open++
  }
  return t
}

const hasScore = (t: DayTally) => t.done + t.missed > 0
const isPerfect = (t: DayTally) => t.done > 0 && t.missed === 0 && t.open === 0

function eachDay(from: DateKey, to: DateKey): DateKey[] {
  const keys: DateKey[] = []
  for (let k = from, i = 0; k <= to && i < MAX_SPAN; k = addDays(k, 1), i++) keys.push(k)
  return keys
}

/** Weekly-target scoring: complete eligible weeks inside the window. Same rules as getHabitMetrics. */
export function weeklyTargetStats(h: Habit, ctx: Ctx, bounds: Bounds, today: DateKey, weekStart: 0 | 1): { eligible: number; completed: number } {
  if (!h.weeklyTarget) return { eligible: 0, completed: 0 }
  const currentWeek = weekStartKey(today, weekStart)
  const firstWeek = weekStartKey(h.createdAt, weekStart)
  let eligible = 0
  let completed = 0
  for (let start = weekStartKey(bounds.from, weekStart), i = 0; start <= bounds.to && i < 600; start = addDays(start, 7), i++) {
    if (start < bounds.from) continue
    if (start === firstWeek && h.createdAt > start) continue
    if (start >= currentWeek || addDays(start, 6) > bounds.to) continue
    const dates = Array.from({ length: 7 }, (_, n) => addDays(start, n)).filter((k) => isScheduled(h, k, ctx))
    if (!dates.length) continue
    eligible++
    const done = dates.filter((k) => isDone(h, ctx.log(h.id, k), k)).length
    if (done >= Math.min(h.weeklyTarget, dates.length)) completed++
  }
  return { eligible, completed }
}

export interface RangeStats {
  range: RangeKey
  from: DateKey
  to: DateKey
  /** Habit-days scored (done + missed). */
  eligible: number
  completed: number
  /** Days that had something to score. */
  eligibleDays: number
  /** Whole percent, or null while the range is too thin to judge (honest first-week state). */
  rate: number | null
  perfectDays: number
  weekly: { hit: number; total: number }
  /** Longest current daily streak across live habits. */
  bestStreak: number
  activeHabits: number
}

export function rangeStats(data: Data, range: RangeKey, today: DateKey, ctx: Ctx = makeCtx(data)): RangeStats {
  const bounds = rangeBounds(range, data, today)
  const weekStart = data.settings.weekStart
  let eligible = 0
  let completed = 0
  let eligibleDays = 0
  let perfectDays = 0
  for (const key of eachDay(bounds.from, bounds.to)) {
    const t = tallyDay(data.habits, ctx, key, today)
    if (hasScore(t)) {
      eligibleDays++
      eligible += t.done + t.missed
      completed += t.done
    }
    if (isPerfect(t)) perfectDays++
  }
  const weekly = { hit: 0, total: 0 }
  for (const h of data.habits) {
    const w = weeklyTargetStats(h, ctx, bounds, today, weekStart)
    weekly.total += w.eligible
    weekly.hit += w.completed
  }
  const live = data.habits.filter((h) => !h.archivedAt && !(h.endsAt && h.endsAt < today))
  const bestStreak = live.reduce((n, h) => (h.weeklyTarget ? n : Math.max(n, currentStreak(h, ctx, today, weekStart))), 0)
  return {
    range, ...bounds, eligible, completed, eligibleDays,
    rate: eligibleDays >= MIN_ELIGIBLE_DAYS && eligible > 0 ? Math.round((completed / eligible) * 100) : null,
    perfectDays, weekly, bestStreak, activeHabits: live.length,
  }
}

export interface HabitConsistency {
  habit: Habit
  unit: 'days' | 'weeks'
  completed: number
  eligible: number
  /** Whole percent, or null when too thin to judge. */
  rate: number | null
}

/** Per-habit consistency over a range. Habits with nothing scored in the range are left out. Sorted high to low, thin data last. */
export function perHabitConsistency(data: Data, range: RangeKey, today: DateKey, ctx: Ctx = makeCtx(data)): HabitConsistency[] {
  const bounds = rangeBounds(range, data, today)
  const weekStart = data.settings.weekStart
  const out: HabitConsistency[] = []
  for (const h of data.habits) {
    if (h.weeklyTarget) {
      const w = weeklyTargetStats(h, ctx, bounds, today, weekStart)
      if (!w.eligible) continue
      out.push({ habit: h, unit: 'weeks', completed: w.completed, eligible: w.eligible, rate: w.eligible >= MIN_HABIT_WEEKS ? Math.round((w.completed / w.eligible) * 100) : null })
      continue
    }
    let eligible = 0
    let completed = 0
    for (const key of eachDay(bounds.from < h.createdAt ? h.createdAt : bounds.from, bounds.to)) {
      const e = entryOn(h, ctx, key, today)
      if (e === 'done') { eligible++; completed++ } else if (e === 'missed') eligible++
    }
    if (!eligible) continue
    out.push({ habit: h, unit: 'days', completed, eligible, rate: eligible >= MIN_HABIT_DAYS ? Math.round((completed / eligible) * 100) : null })
  }
  return out.sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.completed - a.completed || a.habit.order - b.habit.order || a.habit.name.localeCompare(b.habit.name))
}

/** Perfect days (something scored, nothing missed, nothing still open) inside any window. */
export function perfectDays(data: Data, bounds: Bounds, today: DateKey, ctx: Ctx = makeCtx(data)): DateKey[] {
  return eachDay(bounds.from, bounds.to > today ? today : bounds.to).filter((k) => isPerfect(tallyDay(data.habits, ctx, k, today)))
}

export interface WeekRollup {
  from: DateKey
  to: DateKey
  /** True once the whole week is behind us. */
  complete: boolean
  daysWithScore: number
  perfectDays: number
  completed: number
  eligible: number
  rate: number | null
  /** Best daily habit that week: at least 2 scored days and at least 1 completion, so a 0% habit is never praised. */
  bestHabit: { id: string; name: string; completed: number; eligible: number } | null
}

/** Monday (or Sunday) start of the most recent fully finished week. */
export const lastCompletedWeekStart = (today: DateKey, weekStart: 0 | 1): DateKey => addDays(weekStartKey(today, weekStart), -7)

export function weeklyRollup(data: Data, weekStartDate: DateKey, today: DateKey, ctx: Ctx = makeCtx(data)): WeekRollup {
  const from = weekStartDate
  const to = addDays(from, 6)
  const end = to > today ? today : to
  let daysWithScore = 0
  let perfect = 0
  let completed = 0
  let eligible = 0
  const perHabit = new Map<string, { completed: number; eligible: number }>()
  for (const key of eachDay(from, end)) {
    const t = tallyDay(data.habits, ctx, key, today)
    if (hasScore(t)) { daysWithScore++; completed += t.done; eligible += t.done + t.missed }
    if (isPerfect(t)) perfect++
    for (const h of data.habits) {
      const e = entryOn(h, ctx, key, today)
      if (e !== 'done' && e !== 'missed') continue
      const p = perHabit.get(h.id) ?? { completed: 0, eligible: 0 }
      p.eligible++
      if (e === 'done') p.completed++
      perHabit.set(h.id, p)
    }
  }
  let best: WeekRollup['bestHabit'] = null
  let bestRate = -1
  for (const h of data.habits) {
    const p = perHabit.get(h.id)
    if (!p || p.eligible < 2 || p.completed === 0) continue
    const rate = p.completed / p.eligible
    if (rate > bestRate || (rate === bestRate && best && p.completed > best.completed)) {
      best = { id: h.id, name: h.name, ...p }
      bestRate = rate
    }
  }
  return {
    from, to, complete: to < today, daysWithScore, perfectDays: perfect, completed, eligible,
    rate: eligible > 0 && daysWithScore >= MIN_ELIGIBLE_DAYS ? Math.round((completed / eligible) * 100) : null,
    bestHabit: best,
  }
}

export interface WeekdayStrength { weekday: number; rate: number; eligible: number }

/**
 * Strongest weekday over the last 8 finished weeks. Returns null unless the data supports a real difference:
 * at least two weekdays with 4 or more scored habit-days each, and a 10 point gap between best and worst.
 */
export function bestWeekday(data: Data, today: DateKey, ctx: Ctx = makeCtx(data)): WeekdayStrength | null {
  const weekStart = data.settings.weekStart
  const to = addDays(weekStartKey(today, weekStart), -1)
  const from = addDays(to, -(8 * 7 - 1))
  const buckets = Array.from({ length: 7 }, () => ({ completed: 0, eligible: 0 }))
  for (const key of eachDay(from, to)) {
    const t = tallyDay(data.habits, ctx, key, today)
    const b = buckets[dow(key)]
    b.completed += t.done
    b.eligible += t.done + t.missed
  }
  const order = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7)
  const rows = order.map((weekday) => ({ weekday, ...buckets[weekday] })).filter((r) => r.eligible >= 4)
    .map((r) => ({ weekday: r.weekday, eligible: r.eligible, rate: Math.round((r.completed / r.eligible) * 100) }))
  if (rows.length < 2) return null
  const top = rows.reduce((a, b) => (b.rate > a.rate ? b : a))
  const low = rows.reduce((a, b) => (b.rate < a.rate ? b : a))
  return top.rate - low.rate >= 10 ? top : null
}

// ---------------------------------------------------------------------------
// P6.2: overall heatmap and day detail
// ---------------------------------------------------------------------------

export type CellState = 'future' | 'none' | 'some' | 'perfect'
export const HEATMAP_WEEKS = 12

export interface HeatCell {
  date: DateKey
  state: CellState
  done: number
  /** Habits with something to score that day: done + missed + still open. */
  total: number
  /** 0 = nothing done yet, 1 = under half, 2 = half or more. Only meaningful when state is 'some'. */
  level: 0 | 1 | 2
  today: boolean
}

/**
 * The last 12 weeks across every daily habit, newest week last, one column per week (7 cells, week start first).
 * Same truth as the stats above: weekly-target habits are left out, skips are excluded, shields count as done.
 * Days after today are returned as 'future' so the grid stays rectangular and never reads as performance.
 */
export function overallHeatmap(data: Data, today: DateKey, ctx: Ctx = makeCtx(data)): HeatCell[] {
  const start = addDays(weekStartKey(today, data.settings.weekStart), -(HEATMAP_WEEKS - 1) * 7)
  const cells: HeatCell[] = []
  for (let i = 0; i < HEATMAP_WEEKS * 7; i++) {
    const date = addDays(start, i)
    if (date > today) { cells.push({ date, state: 'future', done: 0, total: 0, level: 0, today: false }); continue }
    const t = tallyDay(data.habits, ctx, date, today)
    const total = t.done + t.missed + t.open
    const state: CellState = total === 0 ? 'none' : isPerfect(t) ? 'perfect' : 'some'
    const level = t.done === 0 ? 0 : t.done / total < 0.5 ? 1 : 2
    cells.push({ date, state, done: t.done, total, level, today: date === today })
  }
  return cells
}

export interface DayNoteLine { label: string | null; text: string }
export interface DayDetail { date: DateKey; done: number; total: number; open: number; perfect: boolean; today: boolean; notes: DayNoteLine[] }

/** What the heatmap popover shows for one day: the tally and any notes written that day. */
export function dayDetail(data: Data, date: DateKey, today: DateKey, ctx: Ctx = makeCtx(data)): DayDetail {
  const t = tallyDay(data.habits, ctx, date, today)
  const notes: DayNoteLine[] = []
  for (const n of data.notes) if (n.date === date && n.text.trim()) notes.push({ label: null, text: n.text.trim() })
  const names = new Map(data.habits.map((h) => [h.id, h.name]))
  const habitNotes = data.habitNotes.filter((n) => n.date === date && !n.deletedAt && n.text.trim()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  for (const n of habitNotes) notes.push({ label: names.get(n.habitId) ?? 'Habit note', text: n.text.trim() })
  return { date, done: t.done, open: t.open, total: t.done + t.missed + t.open, perfect: date <= today && isPerfect(t), today: date === today, notes }
}

/** Done and scored days for one daily habit inside a window. Open days and skips are left out, like everywhere else. Weekly-target habits return zeros. */
export function habitWindow(h: Habit, ctx: Ctx, from: DateKey, to: DateKey, today: DateKey): { done: number; eligible: number } {
  let done = 0
  let eligible = 0
  for (const key of eachDay(from < h.createdAt ? h.createdAt : from, to)) {
    const e = entryOn(h, ctx, key, today)
    if (e === 'done') { done++; eligible++ } else if (e === 'missed') eligible++
  }
  return { done, eligible }
}

/* ---------- Telos Year ---------- */

export interface YearStats {
  year: number
  from: DateKey
  to: DateKey
  /** Habit-days done (shields count, skips do not). */
  completed: number
  /** Days with at least one habit done. */
  activeDays: number
  perfectDays: number
  /** Longest run of done scheduled days for any one daily habit, inside the year. */
  bestStreak: number
  topHabit: { name: string; days: number } | null
  /** 0 = nothing done, 1 = some, 2 = perfect. Only days from the first habit to today are present. */
  levels: Record<DateKey, 0 | 1 | 2>
}

/** The year so far (or the whole year once it is over). Pure; uses the same truth rules as the rest of Progress. */
export function yearStats(data: Data, year: number, today: DateKey, ctx: Ctx = makeCtx(data)): YearStats {
  const jan1 = `${year}-01-01`
  const dec31 = `${year}-12-31`
  const first = data.habits.reduce<DateKey>((min, h) => (h.createdAt < min ? h.createdAt : min), dec31)
  const from = first > jan1 ? first : jan1
  const to = today < dec31 ? today : dec31
  const out: YearStats = { year, from, to, completed: 0, activeDays: 0, perfectDays: 0, bestStreak: 0, topHabit: null, levels: {} }
  if (from > to) return out
  const runs = new Map<string, { run: number; best: number; done: number }>()
  for (const h of data.habits) runs.set(h.id, { run: 0, best: 0, done: 0 })
  for (const key of eachDay(from, to)) {
    const t = tallyDay(data.habits, ctx, key, today)
    out.completed += t.done
    if (t.done > 0) out.activeDays++
    if (isPerfect(t)) out.perfectDays++
    const scored = t.done + t.missed + t.open
    out.levels[key] = t.done === 0 ? 0 : t.done / scored < 0.5 ? 1 : 2
    for (const h of data.habits) {
      const r = runs.get(h.id)!
      const e = entryOn(h, ctx, key, today)
      if (e === 'done') { r.run++; r.done++; if (r.run > r.best) r.best = r.run } else if (e === 'missed') r.run = 0
    }
  }
  for (const h of data.habits) {
    const r = runs.get(h.id)!
    if (!h.weeklyTarget && r.best > out.bestStreak) out.bestStreak = r.best
    if (r.done > 0 && (!out.topHabit || r.done > out.topHabit.days)) out.topHabit = { name: h.name, days: r.done }
  }
  return out
}
