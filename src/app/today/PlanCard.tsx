import { useCallback, useEffect, useState } from 'react'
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
import camp from '../../assets/onboarding/camp.webp'
import trailhead from '../../assets/onboarding/trailhead.webp'
import { Calendar, dayLabel } from './Calendar'
import { clock, TaskSheet } from './TaskSheets'
import { AllDone } from './AllDone'
import { NEW_TASK, OPEN_UPCOMING } from './NextUp'
import { SwipeRow } from './SwipeRow'

const pill = 'min-h-11 rounded-full bg-tint px-3 text-[13px] font-semibold'
const VIEWS = [['trail', 'Trail'], ['calendar', 'Calendar']] as const

export function PlanCard({ store, today }: { store: Store; today: DateKey }) {
  const { data } = useStore(store)
  const { settings } = data
  const toast = useToast()
  const tasks = data.tasks ?? []
  const [editing, setEditing] = useState<{ task: ScheduledTask | null; start?: DateKey } | null>(null)
  const [later, setLater] = useState(false)
  const [view, setView] = useState<'trail' | 'calendar'>('trail')
  const [day, setDay] = useState<DateKey>(today)

  // Pulses until Upcoming has been opened today.
  const [invite, setInvite] = useState(() => { try { return localStorage.getItem('telos.upcomingSeen') !== today } catch { return false } })
  useEffect(() => {
    if (!later) return
    setInvite(false)
    try { localStorage.setItem('telos.upcomingSeen', today) } catch { /* it pulses again */ }
  }, [later, today])
  const [allDone, setAllDone] = useState(false)
  const closeAllDone = useCallback(() => setAllDone(false), [])
  // The + button and the "Next up" line live elsewhere on the screen.
  useEffect(() => {
    const add = () => setEditing({ task: null })
    const show = () => setLater(true)
    window.addEventListener(NEW_TASK, add)
    window.addEventListener(OPEN_UPCOMING, show)
    return () => { window.removeEventListener(NEW_TASK, add); window.removeEventListener(OPEN_UPCOMING, show) }
  }, [])

  useEffect(() => { void store.movePlanToTasks(today) }, [store, today, settings.plan])

  const open = upcoming(tasks)
  const overdue = open.filter((t) => isOverdue(t, today))
  const mine = tasks.filter((t) => t.date === today).sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.time ?? '99').localeCompare(b.time ?? '99'))
  const done = mine.filter((t) => t.done).length
  const ahead = open.filter((t) => t.date > today)
  const next = open.find((t) => t.date >= today)
  const marked = new Set(open.map((t) => t.date))
  const onDay = tasks.filter((t) => t.date === day)
  const dates = [...new Set(ahead.map((t) => t.date))]

  const save = (t: ScheduledTask) => {
    void store.saveTask(t)
    if (t.date > today) toast({ message: `Saved for ${dayLabel(t.date)}` })
    // Runs from the tap, as browsers require.
    if (!settings.remindersOn) void turnOnReminders(store).then((p) => toast({ message: reminderToast(p) })).catch(() => {})
  }
  /** Takes a task back to how it was, including the copy that finishing a repeat made. */
  const restore = (t: ScheduledTask) => {
    void store.saveTask(t)
    const copy = nextDate(t)
    if (copy && !t.done) void store.removeTask(`${t.id.split('@')[0]}@${copy}`)
  }
  const finish = (t: ScheduledTask) => {
    haptic(settings.haptics, 'tick')
    playSound(settings.sound, 'complete')
    void store.completeTask(t.id)
    const left = tasks.some((x) => x.date === today && !x.done && x.id !== t.id)
    if (t.date === today && !left) setAllDone(true)
    else toast({ message: 'Task done', action: { label: 'Undo', onClick: () => restore(t) } })
  }
  const toggle = (t: ScheduledTask) => {
    if (!t.done) { finish(t); return }
    haptic(settings.haptics, 'tick')
    restore({ ...t, done: false })
  }
  const moveOn = (t: ScheduledTask) => {
    const date = addDays(t.date < today ? today : t.date, 1)
    haptic(settings.haptics, 'tick')
    void store.saveTask({ ...t, date })
    toast({ message: `Moved to ${dayLabel(date)}`, action: { label: 'Undo', onClick: () => void store.saveTask(t) } })
  }

  const row = (t: ScheduledTask) => {
    const bits = [isOverdue(t, today) ? `Due ${dayLabel(t.date)}` : '', t.time ? clock(t.time) : '', t.repeat !== 'none' ? `Every ${t.repeat.slice(0, -2)}` : ''].filter(Boolean)
    return (
      <SwipeRow key={t.id} onDone={!t.done && t.date <= today ? () => finish(t) : undefined} onLater={() => { if (!t.done) moveOn(t) }}>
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
      </SwipeRow>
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
          <button type="button" className={`${pill} ${invite ? 'invite' : ''}`} onClick={() => setLater(true)}>Upcoming ›</button>
        </div>
        {mine.length === 0
          ? <div className="mt-2">
              <img src={trailhead} alt="" className="h-28 w-full rounded-2xl object-cover" />
              <p className="mt-2 text-sm leading-5 text-muted">One-off things, like “Call the bank”. They never touch your streaks.</p>
            </div>
          : <p className="text-[13px] text-muted">{done} of {mine.length} done</p>}
        <ul className="mt-1">{mine.map(row)}</ul>
        <button type="button" className="mt-2 h-12 w-full rounded-control bg-tint font-semibold" onClick={() => setEditing({ task: null })}>Add a task</button>
      </section>

      <Sheet open={later} onClose={() => setLater(false)} title="Upcoming"
        footer={<button type="button" className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink" onClick={() => setEditing({ task: null, start: view === 'calendar' ? day : undefined })}>{view === 'calendar' ? `Add task on ${dayLabel(day)}` : 'Add a task'}</button>}>
        <div role="group" aria-label="Show" className="grid grid-cols-2 gap-1 rounded-full bg-tint p-1">{VIEWS.map(([v, label]) => <button key={v} type="button" aria-pressed={view === v} className={`min-h-11 rounded-full text-[13px] font-semibold ${view === v ? 'bg-ink text-on-ink' : ''}`} onClick={() => setView(v)}>{label}</button>)}</div>
        {view === 'calendar' ? (
          <div className="task-open mt-3">
            <Calendar value={day} today={today} marked={marked} onPick={setDay} />
            <div className="mt-3 rounded-control bg-tint px-4 py-2">
              <h3 className="text-[13px] font-semibold">{dayLabel(day)}</h3>
              {onDay.length ? <ul>{onDay.map(row)}</ul> : <p className="py-2 text-sm text-muted">A free day.</p>}
            </div>
          </div>
        ) : !next ? (
          <div className="task-open mt-3 overflow-hidden rounded-3xl bg-tint text-center">
            <img src={trailhead} alt="" className="h-52 w-full object-cover" />
            <p className="serif px-4 pt-3 text-[24px] leading-8">The path is clear</p>
            <p className="px-6 pb-4 text-sm text-muted">Nothing scheduled yet. Put your next thing on the trail.</p>
          </div>
        ) : (
          <>
            <button type="button" onClick={() => setEditing({ task: next })} className="task-open relative mt-3 block h-44 w-full overflow-hidden rounded-3xl text-left text-white">
              <img src={camp} alt="" className="absolute inset-0 size-full object-cover" />
              <span className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/85 to-transparent p-4">
                <span className="text-[13px] font-semibold">Next up, {next.date === today ? 'today' : dayLabel(next.date)}</span>
                <span className="serif line-clamp-2 text-[26px] leading-8">{next.title}</span>
                <span className="text-sm">{clock(next.time ?? settings.taskTime ?? '08:00')}</span>
              </span>
            </button>
            <ol className="ml-2 mt-4 border-l-2 border-dashed border-[var(--gold)] pl-4">
              {dates.map((d, i) => (
                <li key={d} className="task-open relative mb-3" style={{ animationDelay: `${Math.min(i, 6) * 60}ms` }}>
                  <span aria-hidden="true" className="absolute -left-[23px] top-1 size-3 rounded-full bg-[var(--gold)]" />
                  <h3 className="text-[13px] font-semibold">{d === addDays(today, 1) ? `Tomorrow, ${dayLabel(d)}` : dayLabel(d)}</h3>
                  <ul className="mt-1 rounded-control bg-tint px-3">{ahead.filter((t) => t.date === d).map(row)}</ul>
                </li>
              ))}
            </ol>
          </>
        )}
      </Sheet>
      {allDone && <AllDone onClose={closeAllDone} />}
      {editing && <TaskSheet key={editing.task?.id ?? 'new'} task={editing.task} start={editing.start} marked={marked} today={today} morning={settings.taskTime ?? '08:00'} onClose={() => setEditing(null)} onSave={save} onDelete={(t) => void store.removeTask(t.id)} />}
    </>
  )
}
