import { useState } from 'react'
import camp from '../../assets/onboarding/camp.webp'
import { addDays } from '../../domain/dates'
import { upcoming, type ScheduledTask } from '../../domain/taskSchedule'
import type { DateKey } from '../../domain/types'
import { surface } from '../habits/ui'
import { dayLabel } from './Calendar'
import { clock } from './TaskSheets'

export const NEW_TASK = 'telos:new-task'
export const OPEN_UPCOMING = 'telos:upcoming'
const KEY = 'telos.taskIntro'
const seen = () => { try { return !!localStorage.getItem(KEY) } catch { return true } }

/** Near the top of Today: the next task within a week, or, once, an introduction for someone with none. */
export function NextUp({ tasks, today }: { tasks: readonly ScheduledTask[]; today: DateKey }) {
  const [closed, setClosed] = useState(seen)
  const next = upcoming(tasks).find((t) => t.date >= today && t.date <= addDays(today, 7))
  const close = () => {
    setClosed(true)
    try { localStorage.setItem(KEY, '1') } catch { /* it simply shows again */ }
  }
  if (next) return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_UPCOMING))} className="task-open mt-3 flex min-h-14 w-full items-center gap-3 rounded-control border border-[var(--gold)] px-4 py-2 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] text-muted">Next up, {next.date === today ? 'today' : dayLabel(next.date)}{next.time ? `, ${clock(next.time)}` : ''}</span>
        <span className="block truncate font-semibold">{next.title}</span>
      </span>
      <span aria-hidden="true">›</span>
    </button>
  )
  if (closed || tasks.length > 0) return null
  return (
    <section aria-label="New: tasks" className={`${surface} task-open mt-3 overflow-hidden`}>
      <img src={camp} alt="" className="h-28 w-full object-cover" />
      <div className="p-4">
        <h2 className="serif text-[20px]">New: plan one-off tasks</h2>
        <p className="mt-1 text-sm text-muted">Rent, birthdays, appointments. Schedule them up to a year ahead and get reminded.</p>
        <div className="mt-3 flex gap-2">
          <button type="button" className="h-11 flex-1 rounded-control bg-ink font-semibold text-on-ink" onClick={() => { close(); window.dispatchEvent(new Event(NEW_TASK)) }}>Add a task</button>
          <button type="button" className="h-11 rounded-control px-4 font-semibold" onClick={close}>Not now</button>
        </div>
      </div>
    </section>
  )
}
