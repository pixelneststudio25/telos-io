import { nextDate, reminders, URGENT_EVERY_MIN, URGENT_TIMES, type ScheduledTask } from '../domain/taskSchedule'
import { toKey } from '../domain/dates'
import type { Settings } from '../domain/types'

export const SNOOZE_MIN = 10
/** With the habit reminders this stays under Android's limit of about 500 alarms per app. */
const MAX_TASK_ALARMS = 90
const KEY = 'telos.taskSnooze'

export type Snoozes = Record<string, { until: number; due: string }>
export interface TaskAlarm { at: number; taskId: string; title: string; body: string; urgent: boolean; actions: boolean }

const due = (t: ScheduledTask) => `${t.date} ${t.time ?? ''}`

export function readSnoozes(): Snoozes {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Snoozes } catch { return {} }
}
/** Kept on this phone: it is this phone that was told to wait. */
export function snooze(task: ScheduledTask, now: number) {
  const kept = Object.fromEntries(Object.entries(readSnoozes()).filter(([, s]) => s.until > now - 86_400_000))
  try { localStorage.setItem(KEY, JSON.stringify({ ...kept, [task.id]: { until: now + SNOOZE_MIN * 60_000, due: due(task) } })) } catch { /* storage unavailable */ }
}

const quietAt = (quiet: Settings['quiet'], d: Date) => {
  if (!quiet) return false
  const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return quiet.from <= quiet.to ? t >= quiet.from && t < quiet.to : t >= quiet.from || t < quiet.to
}

/** Every task alarm the phone should hold, however far ahead. Urgent ones ring through quiet hours. */
export function planTasks(tasks: readonly ScheduledTask[], s: Pick<Settings, 'taskTime' | 'quiet' | 'hideNames'>, now: number, snoozes: Snoozes = {}): TaskAlarm[] {
  const out: TaskAlarm[] = []
  for (const t of tasks) {
    if (t.done) continue
    const urgent = t.level === 'urgent'
    const alarm = (at: number, actions = true) => {
      if (at <= now || (!urgent && quietAt(s.quiet, new Date(at)))) return
      const early = t.level === 'important' && toKey(new Date(at)) < t.date
      out.push({ at, taskId: t.id, title: s.hideNames ? 'A task' : t.title, body: early ? 'Important, due tomorrow' : urgent ? 'Urgent, due now' : 'Due today', urgent, actions: actions && !early })
    }
    let times = reminders(t, s.taskTime).map((d) => d.getTime())
    const held = snoozes[t.id]
    if (held && held.due === due(t)) {
      const again = Array.from({ length: urgent ? URGENT_TIMES : 1 }, (_, i) => held.until + i * URGENT_EVERY_MIN * 60_000)
      times = urgent ? again : [...again, ...times.filter((at) => at > held.until)]
    }
    times.forEach((at) => alarm(at))
    // The one after, so a repeating task still rings if this one is never ticked. No buttons: it isn't a task yet.
    const next = nextDate(t)
    if (next) reminders({ ...t, date: next }, s.taskTime).forEach((d) => alarm(d.getTime(), false))
  }
  return out.sort((a, b) => a.at - b.at).slice(0, MAX_TASK_ALARMS)
}
