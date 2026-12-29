import { addDays } from './dates'
import type { DateKey, PlanTask } from './types'

/** Per day. Tasks live inside settings, which must stay small enough to sync. */
export const MAX_TASKS = 15
export const TASK_MAX = 80

/** Keeps yesterday (for carrying over) and what comes after; everything older has expired. */
export const liveTasks = (tasks: readonly PlanTask[], today: DateKey): PlanTask[] => tasks.filter((t) => t.date >= addDays(today, -1))

/** Open before done; timed before untimed, by time. */
export const dayTasks = (tasks: readonly PlanTask[], date: DateKey): PlanTask[] =>
  tasks.filter((t) => t.date === date).sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.time ?? '99').localeCompare(b.time ?? '99'))

export function addTask(tasks: readonly PlanTask[], date: DateKey, title: string, id: string): PlanTask[] {
  const words = title.trim().slice(0, TASK_MAX)
  if (!words || dayTasks(tasks, date).length >= MAX_TASKS) return [...tasks]
  return [...tasks, { id, date, title: words }]
}

/** Moves yesterday's unfinished tasks to today, up to the limit. Times are dropped: they belonged to yesterday. */
export function carryOver(tasks: readonly PlanTask[], today: DateKey): PlanTask[] {
  const yesterday = addDays(today, -1)
  let room = MAX_TASKS - dayTasks(tasks, today).length
  return tasks.map((t) => (t.date === yesterday && !t.done && room-- > 0 ? { id: t.id, title: t.title, date: today } : t))
}

export const letGo = (tasks: readonly PlanTask[], today: DateKey): PlanTask[] => tasks.filter((t) => !(t.date === addDays(today, -1) && !t.done))
