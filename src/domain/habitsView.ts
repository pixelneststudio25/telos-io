import { addDays, dow, fromKey, toKey, weekStartKey } from './dates'
import { habitPausedOn, isDone, scheduledDay, type Ctx } from './schedule'
import { currentStreak } from './streak'
import type { DateKey, Habit, Season, SeasonTheme } from './types'

/**
 * Pure view logic for the Habits tab. It wraps the app's existing schedule and streak rules
 * (allowed misses, shields, weekly targets, global pause) rather than replacing them,
 * so Today and Habits can never disagree.
 */

// ---- Labels ----------------------------------------------------------------------------------------------

const DAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0]

/** Weekdays a habit runs on (Sunday = 0). null for "N times a week" habits, which have no fixed days. */
export function scheduleWeekdays(h: Habit): number[] | null {
  if (h.weeklyTarget) return null
  if (h.type === 'checklist' && h.daysMode === 'derived') {
    const days = new Set<number>()
    for (const item of h.items) {
      if (item.archivedAt) continue
      for (const d of item.days === 'all' ? [0, 1, 2, 3, 4, 5, 6] : item.days) days.add(d)
    }
    return [...days]
  }
  return h.days
}

export function formatSchedule(h: Habit): string {
  if (h.weeklyTarget) return `${h.weeklyTarget} ${h.weeklyTarget === 1 ? 'time' : 'times'} a week`
  const days = [...new Set(scheduleWeekdays(h) ?? [])]
  if (!days.length) return 'No days selected'
  if (days.length === 7) return 'Every day'
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return 'Weekdays'
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends'
  return MONDAY_FIRST.filter((d) => days.includes(d)).map((d) => DAY_ABBR[d]).join(' · ')
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function formatKind(h: Habit): string {
  if (h.type === 'done') return 'Done or not'
  if (h.type === 'count') return `Count · goal ${h.goal}`
  if (h.type === 'timer') return `Timer · ${h.minutes} min`
  return `Checklist · ${plural(h.items.filter((i) => !i.archivedAt).length, 'item', 'items')}`
}

export function reminderLine(h: Habit, locale?: string): string {
  if (!h.reminder) return 'No reminder'
  const [hh, mm] = h.reminder.split(':').map(Number)
  if (Number.isNaN(hh) || Number.isNaN(mm)) return 'No reminder'
  return `Reminder · ${new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, hh, mm))}`
}

// ---- Pause -----------------------------------------------------------------------------------------------

export const isHabitPaused = (h: Habit, today: DateKey) => habitPausedOn(h, today)

/** Start a pause today. Idempotent. */
export function pauseFrom(h: Habit, today: DateKey): NonNullable<Habit['pauses']> {
  if (habitPausedOn(h, today)) return h.pauses ?? []
  return [...(h.pauses ?? []), { from: today }]
}

/** End the pause that covers today. A pause that began today simply disappears. */
export function resumeOn(h: Habit, today: DateKey): NonNullable<Habit['pauses']> {
  const yesterday = addDays(today, -1)
  return (h.pauses ?? []).flatMap((p) => {
    if (p.to && p.to < today) return [p]
    if (p.from > yesterday) return []
    return [{ from: p.from, to: yesterday }]
  })
}

// ---- Filtering and ordering ------------------------------------------------------------------------------

export type HabitFilter = 'all' | 'today' | 'streak' | 'paused'
export const STREAK_FILTER_MIN = 2

export function filterHabits(habits: Habit[], o: { query: string; filter: HabitFilter; today: DateKey; streakOf: (h: Habit) => number; editOrder?: boolean }): Habit[] {
  const active = habits.filter((h) => !h.archivedAt)
  if (o.editOrder) return active
  const q = o.query.trim().toLocaleLowerCase()
  return active.filter((h) => {
    if (q && !h.name.toLocaleLowerCase().includes(q)) return false
    const paused = habitPausedOn(h, o.today)
    switch (o.filter) {
      case 'all': return true
      case 'today': return !paused && scheduledDay(h, o.today)
      case 'streak': return !paused && o.streakOf(h) >= STREAK_FILTER_MIN
      case 'paused': return paused
    }
  })
}

/** Swap a habit with its neighbour among the given ids (non-archived habits only). Returns the same array when it cannot move. */
export function moveHabit(ids: string[], id: string, direction: -1 | 1): string[] {
  const from = ids.indexOf(id)
  const to = from + direction
  if (from < 0 || to < 0 || to >= ids.length) return ids
  const next = [...ids]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

// ---- Day states ------------------------------------------------------------------------------------------

export type DayState = 'done' | 'miss' | 'skip' | 'off' | 'open' | 'pre' | 'fut'

/**
 * Precedence: future, before the habit existed, not scheduled, explicitly skipped, done,
 * paused or shielded, today still open, otherwise missed.
 * "N times a week" habits have no fixed days, so an undone past day is "off", never "missed".
 */
export function dayState(h: Habit, key: DateKey, ctx: Ctx, today: DateKey): DayState {
  if (key > today) return 'fut'
  if (key < h.createdAt) return 'pre'
  if (!scheduledDay(h, key)) return 'off'
  const log = ctx.log(h.id, key)
  if (log?.skipped) return 'skip'
  if (isDone(h, log, key)) return 'done'
  if (habitPausedOn(h, key) || ctx.paused(key) || ctx.shielded(h.id, key)) return 'skip'
  if (key === today) return 'open'
  return h.weeklyTarget ? 'off' : 'miss'
}

export const DAY_STATE_LABEL: Record<DayState, string> = {
  done: 'Done', miss: 'Missed', skip: 'Skipped', off: 'Off day', open: 'Not done yet', pre: 'Before this habit', fut: 'Upcoming',
}

export interface GridCell { key: DateKey; state: DayState }

export const lastDays = (h: Habit, ctx: Ctx, today: DateKey, n: number): GridCell[] =>
  Array.from({ length: n }, (_, i) => { const key = addDays(today, i - (n - 1)); return { key, state: dayState(h, key, ctx, today) } })

export interface HeatColumn { weekStart: DateKey; monthLabel?: string; cells: GridCell[] }

/** 12 week columns ending with the current week. Cells after today are "fut". */
export function buildHeatGrid(h: Habit, ctx: Ctx, today: DateKey, weekStart: 0 | 1, weeks = 12, locale?: string): HeatColumn[] {
  const first = addDays(weekStartKey(today, weekStart), -7 * (weeks - 1))
  const month = new Intl.DateTimeFormat(locale, { month: 'short' })
  let prev = -1
  return Array.from({ length: weeks }, (_, w) => {
    const start = addDays(first, 7 * w)
    const m = fromKey(start).getMonth()
    const monthLabel = m !== prev ? month.format(fromKey(start)) : undefined
    prev = m
    return { weekStart: start, monthLabel, cells: Array.from({ length: 7 }, (_, i) => { const key = addDays(start, i); return { key, state: dayState(h, key, ctx, today) } }) }
  })
}

export const weekdayLetters = (weekStart: 0 | 1): string[] => (weekStart === 1 ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'])

export const MONTHS_BACK = 3

/** Month grid with leading blanks so the first day lands in the right weekday column. */
export function buildMonthGrid(h: Habit, ctx: Ctx, today: DateKey, offset: number, weekStart: 0 | 1, locale?: string): { title: string; cells: (GridCell | null)[] } {
  const t = fromKey(today)
  const first = new Date(t.getFullYear(), t.getMonth() + offset, 1, 12)
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12).getDate()
  const lead = (first.getDay() - weekStart + 7) % 7
  const cells: (GridCell | null)[] = Array.from({ length: lead }, () => null)
  for (let d = 1; d <= days; d++) {
    const key = toKey(new Date(first.getFullYear(), first.getMonth(), d, 12))
    cells.push({ key, state: dayState(h, key, ctx, today) })
  }
  return { title: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(first), cells }
}

// ---- Totals and milestones -------------------------------------------------------------------------------

export function totalDone(h: Habit, ctx: Ctx, today: DateKey): number {
  let n = 0
  const end = h.archivedAt && h.archivedAt <= today ? addDays(h.archivedAt, -1) : today
  for (let key = h.createdAt, i = 0; key <= end && i < 4000; key = addDays(key, 1), i++) if (isDone(h, ctx.log(h.id, key), key)) n++
  return n
}

export const MILESTONES = [3, 7, 14, 30, 60, 100] as const
export const MILESTONE_MESSAGES: Record<number, string> = {
  3: 'A rhythm is forming.', 7: 'One full week. Keep going.', 14: 'Two weeks strong.', 30: 'A month of showing up.', 60: 'Sixty days. This is who you are.', 100: 'One hundred days. Remarkable.',
}

export const reachedMilestones = (best: number): number[] => MILESTONES.filter((m) => best >= m)

export function nextMilestone(best: number, current: number): { days: number; togo: number } | null {
  const m = MILESTONES.find((x) => x > best)
  return m === undefined ? null : { days: m, togo: Math.max(0, m - current) }
}

export const milestoneCaption = (best: number, current: number): string => {
  const n = nextMilestone(best, current)
  return n ? `Next badge: ${n.days} days · ${n.togo} to go` : 'Every milestone reached'
}

/** A celebration fires only when an action raises the streak onto a milestone. */
export const celebrationFor = (prev: number, next: number): number | null =>
  next > prev && (MILESTONES as readonly number[]).includes(next) ? next : null

/** First day of the current run of done days, so the same run never celebrates the same milestone twice. */
export function runStart(h: Habit, ctx: Ctx, today: DateKey, streak: number): DateKey {
  let seen = 0
  for (let i = 0; i < 4000; i++) {
    const key = addDays(today, -i)
    if (key < h.createdAt) break
    if (isDone(h, ctx.log(h.id, key), key) && scheduledDay(h, key)) { seen++; if (seen >= streak) return key }
  }
  return today
}

export const celebrationKey = (habitId: string, milestone: number, start: DateKey) => `${habitId}:${milestone}:${start}`

export const streakOf = (h: Habit, ctx: Ctx, today: DateKey, weekStart: 0 | 1): number => currentStreak(h, ctx, today, weekStart)

// ---- Seasons ---------------------------------------------------------------------------------------------

export interface SeasonTemplate { name: string; days: number; blurb: string; theme: SeasonTheme }
export const SEASON_TEMPLATES: SeasonTemplate[] = [
  { name: '30-day reading sprint', days: 30, blurb: 'Read a little, every day.', theme: 'fresh' },
  { name: 'Advent', days: 24, blurb: 'Prepare and slow down through December.', theme: 'advent' },
  { name: 'Lent', days: 40, blurb: 'Forty days of intentional focus.', theme: 'lent' },
  { name: 'Ramadan', days: 30, blurb: 'A month of rhythm and reflection.', theme: 'ramadan' },
  { name: 'Exam prep', days: 21, blurb: 'Protect study time for three weeks.', theme: 'fresh' },
  { name: 'January reset', days: 31, blurb: 'A fresh start, one habit at a time.', theme: 'fresh' },
]
export const SEASON_LENGTHS = [7, 14, 21, 30, 40, 60]
export const SEASON_NAME_MAX = 40

export type SeasonStatus = 'upcoming' | 'active' | 'past'
export const seasonStatus = (s: Season, today: DateKey): SeasonStatus =>
  s.startsAt > today ? 'upcoming' : s.endsAt < today || (!!s.endedAt && s.endedAt <= today) ? 'past' : 'active'

const daysBetween = (a: DateKey, b: DateKey) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000)
export const seasonLength = (s: Pick<Season, 'startsAt' | 'endsAt'>) => Math.max(1, daysBetween(s.startsAt, s.endsAt) + 1)
/** Real day number, clamped to 1..length. */
export const seasonDayNumber = (s: Pick<Season, 'startsAt' | 'endsAt'>, today: DateKey) => Math.min(seasonLength(s), Math.max(1, daysBetween(s.startsAt, today) + 1))

export const RING_CIRCUMFERENCE = 163.4
export const ringOffset = (day: number, total: number) => RING_CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, day / Math.max(1, total))))

export function validateSeasonDraft(name: string, habitIds: string[]): 'name' | 'habits' | null {
  if (!name.trim() || name.trim().length > SEASON_NAME_MAX) return 'name'
  return habitIds.length ? null : 'habits'
}

/** "5 Dec – 3 Jan" */
export function seasonRange(s: Pick<Season, 'startsAt' | 'endsAt'>, locale?: string): string {
  const f = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
  return `${f.format(fromKey(s.startsAt))} – ${f.format(fromKey(s.endsAt))}`
}

export const weekdayName = (key: DateKey, locale?: string) => new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(fromKey(key))
export const fullDate = (key: DateKey, locale?: string) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(fromKey(key))
export const weekdayIndex = dow
