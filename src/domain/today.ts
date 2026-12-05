import { addDays } from './dates'
import { currentStreak, weeklyStreak } from './streak'
import { isDone, isScheduled, itemsForDay, weekProgress, type Ctx } from './schedule'
import type { ChecklistItem, Data, DateKey, Habit, Log, TimeOfDay, TimerState } from './types'

export const BACKFILL_DAYS = 7
/** How far back day navigation (arrows and the calendar sheet) will go. Editing still stops at BACKFILL_DAYS. */
export const MAX_DAYS_BACK = 30
export const SHIELDS_PER_MONTH = 2
/** Flat list (no section headings) up to this many habits. */
export const FLAT_LIMIT = 6

export type Block = Exclude<TimeOfDay, 'anytime'>
const BLOCKS: Block[] = ['morning', 'afternoon', 'evening']
export const blockOfHour = (h: number): Block => (h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening')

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

const BLOCK_MINUTES: Record<TimeOfDay, number> = { morning: 8 * 60, afternoon: 14 * 60, evening: 19 * 60, anytime: 23 * 60 }
const reminderMinutes = (hhmm?: string): number | undefined => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined
}
/** Next-up ordering: reminder time first, otherwise the middle of its time block, then the user's own order. */
export const sortKey = (h: Habit): number => reminderMinutes(h.reminder) ?? BLOCK_MINUTES[h.timeOfDay]
export const orderRows = (rows: Row[]): Row[] => [...rows].sort((a, b) => sortKey(a.habit) - sortKey(b.habit) || a.habit.order - b.habit.order)

export interface Groups { now: Row[]; later: { block: Block; rows: Row[] }[]; done: Row[] }

/**
 * Now = the current time block, anything anytime, and anything overdue from an earlier block.
 * Later = remaining blocks. Done = everything that is not open. `settled` lets a just-finished row stay put while its check draws.
 */
export function groupRows(rows: Row[], nowBlock: Block, settled?: (r: Row) => boolean): Groups {
  const ordered = orderRows(rows)
  const nowIdx = BLOCKS.indexOf(nowBlock)
  const now: Row[] = [], done: Row[] = []
  const later = new Map<Block, Row[]>()
  for (const r of ordered) {
    if (r.state !== 'open' && (!settled || settled(r))) { done.push(r); continue }
    const t = r.habit.timeOfDay
    if (r.state !== 'open' || t === 'anytime' || BLOCKS.indexOf(t) <= nowIdx) now.push(r)
    else later.set(t, [...(later.get(t) ?? []), r])
  }
  return { now, done, later: BLOCKS.filter((b) => later.has(b)).map((block) => ({ block, rows: later.get(block)! })) }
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
export const isEmptyLog = (l: Log): boolean => !l.done && !l.skipped && !l.value && !l.seconds && !l.items?.length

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
