import { addDays, dow, weekStartKey } from './dates'
import type { ChecklistItem, DateKey, Habit, Log } from './types'

export interface Ctx {
  log: (habitId: string, key: DateKey) => Log | undefined
  shielded: (habitId: string, key: DateKey) => boolean
  paused: (key: DateKey) => boolean
}

/** Items that apply on a day. History-safe: computed from item dates and weekdays, no snapshots. */
export function itemDaysOn(item: ChecklistItem, key: DateKey): 'all' | number[] {
  const historic = item.scheduleHistory?.find((period) => period.from <= key && key < period.until)
  if (historic) return historic.days
  return item.days
}

export function itemsForDay(h: Habit, key: DateKey): ChecklistItem[] {
  const d = dow(key)
  return h.items
    .filter((i) => {
      if (i.createdAt > key || (i.archivedAt && key >= i.archivedAt)) return false
      const days = itemDaysOn(i, key)
      return days === 'all' || days.includes(d)
    })
    .sort((a, b) => a.order - b.order)
}

/** True when the habit is paused on this day (its own pause, not the global one). */
export function habitPausedOn(h: Habit, key: DateKey): boolean {
  return !!h.pauses?.some((p) => key >= p.from && (!p.to || key <= p.to))
}

/** The habit's own rhythm for a day, ignoring every kind of pause. */
export function scheduledDay(h: Habit, key: DateKey): boolean {
  if (key < h.createdAt) return false
  if (h.endsAt && key > h.endsAt) return false
  if (h.archivedAt && key >= h.archivedAt) return false
  if (h.weeklyTarget) return h.type === 'checklist' ? itemsForDay(h, key).length > 0 : true
  if (h.type === 'checklist' && h.daysMode === 'derived') return itemsForDay(h, key).length > 0
  if (!h.days.includes(dow(key))) return false
  if (h.type === 'checklist') return itemsForDay(h, key).length > 0
  return true
}

export function isScheduled(h: Habit, key: DateKey, ctx: Pick<Ctx, 'paused'>): boolean {
  if (!scheduledDay(h, key)) return false
  if (habitPausedOn(h, key)) return false
  if (ctx.paused(key)) return false
  return true
}

/** Weekdays the habit runs on but that have no checklist items (editor shows "Nothing on Tuesday"). */
export function emptyDays(h: Habit, reference: DateKey): number[] {
  if (h.type !== 'checklist' || h.daysMode !== 'set') return []
  return h.days.filter((d) => itemsForDay(h, addDays(reference, (d - dow(reference) + 7) % 7)).length === 0)
}

export function isDone(h: Habit, log: Log | undefined, key: DateKey): boolean {
  if (!log) return false
  switch (h.type) {
    case 'done': return log.done
    case 'count': return (log.value ?? 0) >= h.goal
    case 'timer': return h.timerMode === 'stopwatch' ? log.done : log.done || (log.seconds ?? 0) >= h.minutes * 60
    case 'checklist': {
      const today = itemsForDay(h, key)
      return today.length > 0 && today.every((i) => log.items?.includes(i.id))
    }
  }
}

export function weekProgress(h: Habit, ctx: Ctx, key: DateKey, weekStart: 0 | 1 = 1): { done: number; target: number } {
  const start = weekStartKey(key, weekStart)
  let done = 0
  for (let i = 0; i < 7; i++) {
    const k = addDays(start, i)
    if (isDone(h, ctx.log(h.id, k), k)) done++
  }
  return { done, target: h.weeklyTarget ?? 0 }
}
