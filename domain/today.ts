import { addDays } from './dates'
import { currentStreak, weeklyStreak } from './streak'
import { isDone, isScheduled, itemsForDay, weekProgress, type Ctx } from './schedule'
import type { ChecklistItem, Data, DateKey, Habit, Log, TimeOfDay, TimerState } from './types'

export const BACKFILL_DAYS = 7
/** How far back day navigation (arrows and the calendar sheet) will go. Editing still stops at BACKFILL_DAYS. */
export const MAX_DAYS_BACK = 30
export const SHIELDS_PER_MONTH = 2

export function makeCtx(data: Data): Ctx {
  const logs = new Map(data.logs.map((l) => [`${l.habitId}|${l.date}`, l]))
  const shields = new Set(data.shields.map((s) => `${s.habitId}|${s.date}`))
  const p = data.settings.pause
  return {
    log: (id, k) => logs.get(`${id}|${k}`),
    shielded: (id, k) => shields.has(`${id}|${k}`),
    paused: (k) => !!p && k >= p.from && (!p.to || k <= p.to),
  }
}

/** editable: today and the last 7 days. future: planning view only. locked: older than the backfill window. */
export type Access = 'editable' | 'future' | 'locked'
export const accessOf = (key: DateKey, today: DateKey): Access =>
  key > today ? 'future' : key < addDays(today, -BACKFILL_DAYS) ? 'locked' : 'editable'

export type RowState = 'open' | 'done' | 'skipped' | 'shielded' | 'rest'
export interface Row {
  habit: Habit
  state: RowState
  log?: Log
  /** Checklist items that apply on this day. */
  items: ChecklistItem[]
  checked: string[]
  week?: { done: number; target: number }
  streak: number
  streakUnit: 'day' | 'week'
}
export interface DayView { key: DateKey; rows: Row[]; done: number; total: number; paused: boolean }

export function buildDay(data: Data, key: DateKey, today: DateKey, ctx: Ctx): DayView {
  const ws = data.settings.weekStart
  const paused = ctx.paused(key)
  const rows: Row[] = []
  if (!paused) {
    for (const h of data.habits) {
      if (!isScheduled(h, key, ctx)) continue
      const log = ctx.log(h.id, key)
      const items = h.type === 'checklist' ? itemsForDay(h, key) : []
      const week = h.weeklyTarget ? weekProgress(h, ctx, key, ws) : undefined
      let state: RowState
      if (isDone(h, log, key)) state = 'done'
      else if (log?.skipped) state = 'skipped'
      else if (ctx.shielded(h.id, key)) state = 'shielded'
      else if (week && week.done >= week.target) state = 'rest'
      else state = 'open'
      rows.push({
        habit: h, state, log, items, week,
        checked: (log?.items ?? []).filter((id) => items.some((i) => i.id === id)),
        streak: h.weeklyTarget ? weeklyStreak(h, ctx, today, ws) : currentStreak(h, ctx, today, ws),
        streakUnit: h.weeklyTarget ? 'week' : 'day',
      })
    }
  }
  const counted = rows.filter((r) => r.state === 'open' || r.state === 'done')
  return { key, rows, paused, total: counted.length, done: counted.filter((r) => r.state === 'done').length }
}

/** Longest running daily streak across habits, shown as plain text in the Today hero. */
export const bestStreak = (rows: Row[]): number => rows.reduce((n, r) => (r.streakUnit === 'day' ? Math.max(n, r.streak) : n), 0)

const reminderMinutes = (hhmm?: string): number | undefined => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined
}

/** Fraction of scheduled habits finished on a day, or null when nothing was scheduled. Drives the month sheet tint. */
export function completion(data: Data, key: DateKey, today: DateKey, ctx: Ctx): number | null {
  const v = buildDay(data, key, today, ctx)
  return v.total === 0 ? null : v.done / v.total
}

const monthOf = (k: DateKey) => k.slice(0, 7)
export const shieldsLeft = (data: Data, key: DateKey): number =>
  Math.max(0, SHIELDS_PER_MONTH - data.shields.filter((s) => monthOf(s.date) === monthOf(key)).length)

/** Log after a change: derived completion for count, timer and checklist habits. */
export function finalize(h: Habit, log: Log, key: DateKey): Log {
  let done = log.done
  if (h.type === 'count') done = (log.value ?? 0) >= h.goal
  else if (h.type === 'timer') done = h.timerMode === 'stopwatch' ? log.done : (log.seconds ?? 0) >= h.minutes * 60
  else if (h.type === 'checklist') {
    const items = itemsForDay(h, key)
    done = items.length > 0 && items.every((i) => log.items?.includes(i.id))
  }
  return { ...log, done }
}
export const isEmptyLog = (l: Log): boolean => !l.done && !l.skipped && !l.value && !l.seconds && !l.items?.length && l.snoozedTo === undefined

export function timerSeconds(log: Log | undefined, timer: TimerState | null, habitId: string, key: DateKey, nowMs: number): number {
  const base = log?.seconds ?? 0
  if (timer && timer.habitId === habitId && timer.date === key) return base + Math.max(0, Math.floor((nowMs - timer.startedAt) / 1000))
  return base
}

export const clock = (total: number): string => {
  const s = Math.max(0, Math.round(total))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export const formatReminder = (hhmm?: string): string | undefined => {
  const mins = reminderMinutes(hhmm)
  if (mins === undefined) return undefined
  const h = Math.floor(mins / 60), m = mins % 60
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

// ---- Sections by the clock (Today redesign) ----
/** A habit is "Now" when it is due within this many hours. */
export const NOW_WINDOW_HOURS = 2
/** Shown as "Earlier today" when it was due more than this many hours ago. */
export const OVERDUE_AFTER_HOURS = 1
/** Snoozing pushes a habit this many hours later. */
export const SNOOZE_HOURS = 3
const BLOCK_HOUR: Record<TimeOfDay, number | null> = { morning: 8, afternoon: 14, evening: 19, anytime: null }

/** The hour a habit is scheduled for: its reminder, otherwise the start of its time block. null = anytime. */
export function scheduledHour(h: Habit): number | null {
  const mins = reminderMinutes(h.reminder)
  return mins !== undefined ? Math.floor(mins / 60) : BLOCK_HOUR[h.timeOfDay]
}
/** Scheduled hour after a snooze. */
export const effectiveHour = (r: Row): number | null => r.log?.snoozedTo ?? scheduledHour(r.habit)
/** Ordering inside a section: timed habits first, anytime last, then the user's own order. */
export const hourKey = (r: Row): number => (effectiveHour(r) ?? 50) * 60 + (r.log?.snoozedTo === undefined ? (reminderMinutes(r.habit.reminder) ?? 0) % 60 : 0)
const byClock = (a: Row, b: Row) => hourKey(a) - hourKey(b) || a.habit.order - b.habit.order

export type SectionId = 'now' | 'later' | 'done'
export function sectionOf(r: Row, nowHour: number, isToday: boolean, settled = true): SectionId {
  if (r.state !== 'open' && settled) return 'done'
  if (!isToday) return 'now'
  const at = effectiveHour(r)
  return at === null || at <= nowHour + NOW_WINDOW_HOURS ? 'now' : 'later'
}
export const isOverdue = (r: Row, nowHour: number, isToday: boolean): boolean => {
  const at = effectiveHour(r)
  return isToday && r.state === 'open' && at !== null && at < nowHour - OVERDUE_AFTER_HOURS
}
/** Hour a snooze would land on: three hours past the later of now and the current schedule, capped at 23. */
export const snoozeHour = (r: Row, nowHour: number): number => Math.min(23, Math.max(nowHour, effectiveHour(r) ?? nowHour) + SNOOZE_HOURS)

export interface Sections { now: Row[]; later: Row[]; done: Row[]; hero?: Row }
/** Now / Later today / Done. `settled` lets a just-finished row stay put while its check draws. The hero is the first open Now row. */
export function sectionRows(rows: Row[], nowHour: number, isToday: boolean, settled?: (r: Row) => boolean): Sections {
  const now: Row[] = [], later: Row[] = [], done: Row[] = []
  for (const r of [...rows].sort(byClock)) {
    const s = sectionOf(r, nowHour, isToday, settled ? settled(r) : true)
    if (s === 'done') done.push(r)
    else if (s === 'later') later.push(r)
    else now.push(r)
  }
  return { now, later, done, hero: isToday ? now.find((r) => r.state === 'open') : undefined }
}

/**
 * The habit the "Complete next" shortcut ticks: the next open Done-or-not habit today, Now first, then Later, in clock order.
 * Counts, timers and checklists are never ticked blindly: finishing them takes a real number, time or list.
 */
export function nextTickable(data: Data, today: DateKey, nowHour: number): Row | undefined {
  const view = buildDay(data, today, today, makeCtx(data))
  if (view.paused) return undefined
  const s = sectionRows(view.rows, nowHour, true)
  return [...s.now, ...s.later].find((r) => r.state === 'open' && r.habit.type === 'done')
}
