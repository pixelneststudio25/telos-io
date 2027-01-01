import { addDays } from './dates'
import type { ClockTime, DateKey } from './types'

export type Level = 'normal' | 'important' | 'urgent'
export type Repeat = 'none' | 'weekly' | 'monthly' | 'yearly'

export interface ScheduledTask {
  id: string
  title: string
  date: DateKey
  time?: ClockTime
  level: Level
  repeat: Repeat
  /** The day of the month it was first set for, so a 31st doesn't drift to the 28th for good. */
  day: number
  note?: string
  done?: boolean
}

export const EVE_TIME: ClockTime = '18:00'
export const URGENT_EVERY_MIN = 5
export const URGENT_TIMES = 6

const pad = (n: number) => String(n).padStart(2, '0')
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Up to one year ahead, today included. */
export const canSchedule = (date: DateKey, today: DateKey) => date >= today && date <= addDays(today, 366)

export function nextDate(task: Pick<ScheduledTask, 'date' | 'repeat' | 'day'>): DateKey | null {
  if (task.repeat === 'none') return null
  if (task.repeat === 'weekly') return addDays(task.date, 7)
  let [year, month] = task.date.split('-').map(Number)
  if (task.repeat === 'yearly') year++
  else if (++month > 12) { month = 1; year++ }
  return `${year}-${pad(month)}-${pad(Math.min(task.day, daysIn(year, month)))}` as DateKey
}

/** Marks a task done. A repeating one also returns its next occurrence, with an id two devices would agree on. */
export function complete(task: ScheduledTask): ScheduledTask[] {
  const done = { ...task, done: true }
  const date = nextDate(task)
  if (task.done || !date) return [done]
  const series = task.id.split('@')[0]
  return [done, { ...task, id: `${series}@${date}`, date, done: false }]
}

export const isOverdue = (task: ScheduledTask, today: DateKey) => !task.done && task.date < today

/** Open tasks in date order, overdue first. A day with no time sorts after timed ones. */
export const upcoming = (tasks: readonly ScheduledTask[]) =>
  tasks.filter((t) => !t.done).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '99').localeCompare(b.time ?? '99'))

/** Every local moment a task should notify. Urgent tasks need a time; without one they use the default. */
export function reminders(task: ScheduledTask, defaultTime: ClockTime = '08:00'): Date[] {
  if (task.done) return []
  const at = (date: DateKey, time: ClockTime) => new Date(`${date}T${time}:00`)
  const due = at(task.date, task.time ?? defaultTime)
  if (task.level === 'important') return [at(addDays(task.date, -1), EVE_TIME), due]
  if (task.level === 'urgent') return Array.from({ length: URGENT_TIMES }, (_, i) => new Date(due.getTime() + i * URGENT_EVERY_MIN * 60_000))
  return [due]
}
