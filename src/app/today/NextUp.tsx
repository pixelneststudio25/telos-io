import { useState } from 'react'
import camp from '../../assets/onboarding/camp.webp'
import type { ScheduledTask } from '../../domain/taskSchedule'
import { surface } from '../habits/ui'

export const NEW_TASK = 'telos:new-task'
export const OPEN_UPCOMING = 'telos:upcoming'
const KEY = 'telos.taskIntro'
const seen = () => { try { return !!localStorage.getItem(KEY) } catch { return true } }

/** An introduction to tasks, shown once to someone who has none. */
export function NextUp({ tasks }: { tasks: readonly ScheduledTask[] }) {
  const [closed, setClosed] = useState(seen)
  const close = () => {
    setClosed(true)
    try { localStorage.setItem(KEY, '1') } catch { /* it simply shows again */ }
  }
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
