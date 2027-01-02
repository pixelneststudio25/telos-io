import { useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { addDays } from '../../domain/dates'
import { isOverdue, nextDate, upcoming, type ScheduledTask } from '../../domain/taskSchedule'
import type { DateKey } from '../../domain/types'
import { Icon } from '../../icons'
import { haptic } from '../../lib/haptics'
import { reminderToast, turnOnReminders } from '../../lib/notifyAsk'
import { playSound } from '../../lib/sound'
import { useStore, type Store } from '../../state/store'
import { surface } from '../habits/ui'
import { clock, dayLabel, TaskSheet } from './TaskSheets'

const pill = 'min-h-11 rounded-full bg-tint px-3 text-[13px] font-semibold'
const RANGES = [['Week', 7], ['Month', 31], ['All', 366]] as const

export function PlanCard({ store, today }: { store: Store; today: DateKey }) {
  const { data } = useStore(store)
  const { settings } = data
  const toast = useToast()
  const tasks = data.tasks ?? []
  const [editing, setEditing] = useState<{ task: ScheduledTask | null } | null>(null)
  const [later, setLater] = useState(false)
  const [range, setRange] = useState<number>(7)

  useEffect(() => { void store.movePlanToTasks(today) }, [store, today, settings.plan])

  const open = upcoming(tasks)
  const overdue = open.filter((t) => isOverdue(t, today))
  const mine = tasks.filter((t) => t.date === today).sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.time ?? '99').localeCompare(b.time ?? '99'))
  const done = mine.filter((t) => t.done).length
  const ahead = open.filter((t) => t.date > today && t.date <= addDays(today, range))
  const dates = [...new Set(ahead.map((t) => t.date))]

  const save = (t: ScheduledTask) => {
    void store.saveTask(t)
    if (t.date > today) toast({ message: `Saved for ${dayLabel(t.date)}` })
    // Runs from the tap, as browsers require.
    if (!settings.remindersOn) void turnOnReminders(store).then((p) => toast({ message: reminderToast(p) })).catch(() => {})
  }
  const toggle = (t: ScheduledTask) => {
    haptic(settings.haptics, 'tick')
    if (!t.done) { playSound(settings.sound, 'complete'); void store.completeTask(t.id); return }
    void store.saveTask({ ...t, done: false })
    // Unticking a repeating task takes back the copy that ticking it made.
    const next = nextDate(t)
    if (next) void store.removeTask(`${t.id.split('@')[0]}@${next}`)
  }

  const row = (t: ScheduledTask) => {
    const bits = [isOverdue(t, today) ? `Due ${dayLabel(t.date)}` : '', t.time ? clock(t.time) : '', t.repeat !== 'none' ? `Every ${t.repeat.slice(0, -2)}` : ''].filter(Boolean)
    return (
      <li key={t.id} className="flex min-h-12 items-center gap-1">
        <button type="button" role="checkbox" aria-checked={!!t.done} aria-label={t.title} disabled={t.date > today} onClick={() => toggle(t)} className="-ml-2 grid size-11 shrink-0 place-items-center disabled:opacity-40">
          <span className={`grid size-6 place-items-center rounded-full border-2 ${t.done ? 'badge-pop border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--line)]'}`}>{t.done && <Icon name="check" size={14} />}</span>
        </button>
        <button type="button" aria-label={`Edit ${t.title}`} onClick={() => setEditing({ task: t })} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left">
          <span className="min-w-0 flex-1">
            <span className={`block break-words text-[15px] leading-5 ${t.done ? 'text-muted line-through' : ''}`}>{t.title}</span>
            {bits.length > 0 && <span className={`block text-[13px] ${isOverdue(t, today) ? 'font-semibold text-danger' : 'text-muted'}`}>{bits.join(', ')}</span>}
          </span>
          {t.level !== 'normal' && !t.done && <span className={`shrink-0 rounded-full px-2 py-1 text-[12px] font-semibold ${t.level === 'urgent' ? 'bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger' : 'bg-[color-mix(in_srgb,var(--gold)_20%,transparent)]'}`}>{t.level === 'urgent' ? 'Urgent' : 'Important'}</span>}
        </button>
      </li>
    )
  }

  return (
    <>
      {overdue.length > 0 && (
        <section data-testid="overdue-card" className={`${surface} mt-5 border border-[var(--gold)] p-4`}>
          <h2 className="serif text-[22px] leading-7">Overdue</h2>
          <ul className="mt-1">{overdue.map(row)}</ul>
        </section>
      )}
      <section data-tour="plan" data-testid="plan-card" className={`${surface} mt-5 p-4`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="serif text-[22px] leading-7">Today’s tasks</h2>
          <button type="button" className={pill} onClick={() => setLater(true)}>Upcoming</button>
        </div>
        {mine.length === 0
          ? <p className="mt-1 text-sm leading-5 text-muted">One-off things, like “Call the bank”. They never touch your streaks.</p>
          : <p className="text-[13px] text-muted">{done} of {mine.length} done</p>}
        <ul className="mt-1">{mine.map(row)}</ul>
        <button type="button" className="mt-2 h-12 w-full rounded-control bg-tint font-semibold" onClick={() => setEditing({ task: null })}>Add a task</button>
      </section>

      <Sheet open={later} onClose={() => setLater(false)} title="Upcoming"
        footer={<button type="button" className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink" onClick={() => setEditing({ task: null })}>Add a task</button>}>
        <div role="group" aria-label="Show" className="flex gap-2">{RANGES.map(([label, days]) => <button key={label} type="button" aria-pressed={range === days} className={`${pill} ${range === days ? '!bg-ink text-on-ink' : ''}`} onClick={() => setRange(days)}>{label}</button>)}</div>
        {dates.length === 0 && <p className="mt-4 text-muted">Nothing scheduled here yet.</p>}
        {dates.map((d) => (
          <div key={d} className="mt-4">
            <h3 className="text-[13px] font-semibold">{d === addDays(today, 1) ? `Tomorrow, ${dayLabel(d)}` : dayLabel(d)}</h3>
            <ul>{ahead.filter((t) => t.date === d).map(row)}</ul>
          </div>
        ))}
      </Sheet>
      {editing && <TaskSheet key={editing.task?.id ?? 'new'} task={editing.task} today={today} morning={settings.taskTime ?? '08:00'} onClose={() => setEditing(null)} onSave={save} onDelete={(t) => void store.removeTask(t.id)} />}
    </>
  )
}
