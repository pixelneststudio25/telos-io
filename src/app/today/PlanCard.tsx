import { useState } from 'react'
import { TimeSheet } from '../../components/TimeSheet'
import { useToast } from '../../components/Toast'
import { addDays } from '../../domain/dates'
import { addTask, carryOver, dayTasks, letGo, liveTasks, MAX_TASKS, quickTimes, TASK_MAX } from '../../domain/plan'
import type { DateKey, PlanTask } from '../../domain/types'
import { isQuiet } from '../../../supabase/functions/_shared/due'
import { Icon } from '../../icons'
import { haptic } from '../../lib/haptics'
import { reminderToast, turnOnReminders } from '../../lib/notifyAsk'
import { playSound } from '../../lib/sound'
import { useStore, type Store } from '../../state/store'
import { newId, surface } from '../habits/ui'

const clock = (hhmm: string) => new Date(2000, 0, 1, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3))).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

export function PlanCard({ store, today }: { store: Store; today: DateKey }) {
  const { settings } = useStore(store).data
  const toast = useToast()
  const tomorrow = addDays(today, 1)
  const [date, setDate] = useState(today)
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const [timing, setTiming] = useState<PlanTask | null>(null)
  const all = liveTasks(settings.plan ?? [], today)
  const day = date === tomorrow ? tomorrow : today
  const list = dayTasks(all, day)
  const done = list.filter((t) => t.done).length
  const left = dayTasks(all, addDays(today, -1)).filter((t) => !t.done).length
  const save = (plan: PlanTask[]) => void store.updateSettings({ plan })
  const patch = (id: string, change: Partial<PlanTask>) => save(all.map((t) => (t.id === id ? { ...t, ...change } : t)))

  /** Adds what is typed, with a time if one was chosen. */
  const add = (time?: string) => {
    if (!text.trim()) return
    const id = newId()
    const next = addTask(all, day, text, id).map((t) => (t.id === id && time ? { ...t, time } : t))
    save(next)
    setText('')
    if (time) remind(time)
    return next.find((t) => t.id === id)
  }
  const toggle = (t: PlanTask) => {
    patch(t.id, { done: !t.done })
    haptic(settings.haptics, 'tick')
    if (!t.done) playSound(settings.sound, 'complete')
  }
  /** Says so when the time would be silent, and turns reminders on. Runs from the tap, as browsers require. */
  const remind = (time: string) => {
    if (isQuiet(time, settings.quiet)) toast({ message: `${clock(time)} is in your quiet hours, so no reminder will sound` })
    else if (!settings.remindersOn) void turnOnReminders(store).then((p) => toast({ message: reminderToast(p) })).catch(() => {})
  }
  const setTime = (time: string) => {
    if (!timing) return
    patch(timing.id, { time })
    remind(time)
  }

  return (
    <section data-tour="plan" data-testid="plan-card" className={`${surface} mt-5 p-4`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="serif text-[22px] leading-7">{day === today ? 'Today’s plan' : 'Tomorrow’s plan'}</h2>
        <button type="button" className="min-h-11 rounded-full bg-tint px-3 text-[13px] font-semibold" onClick={() => setDate(day === today ? tomorrow : today)}>{day === today ? 'Plan tomorrow' : 'Back to today'}</button>
      </div>

      {day === today && left > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 rounded-control bg-tint px-3 py-1 text-sm">
          <span className="min-w-0 flex-1">{left} unfinished from yesterday</span>
          <button type="button" className="min-h-11 font-semibold text-accent" onClick={() => save(carryOver(all, today))}>Bring over</button>
          <button type="button" className="min-h-11 font-semibold text-muted" onClick={() => save(letGo(all, today))}>Let go</button>
        </div>
      )}

      {list.length === 0
        ? <p className="mt-1 text-sm leading-5 text-muted">One-off things for the day, like “Call the bank”. They clear at midnight and never touch your streaks.</p>
        : <p className="text-[13px] text-muted">{done} of {list.length} done</p>}

      <ul className="mt-1">
        {list.map((t) => (
          <li key={t.id} className="flex min-h-12 items-center gap-1">
            <button type="button" role="checkbox" aria-checked={!!t.done} aria-label={t.title} disabled={day !== today} onClick={() => toggle(t)} className="-ml-2 grid size-11 shrink-0 place-items-center disabled:opacity-40">
              <span className={`grid size-6 place-items-center rounded-full border-2 ${t.done ? 'badge-pop border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--line)]'}`}>{t.done && <Icon name="check" size={14} />}</span>
            </button>
            <span className={`min-w-0 flex-1 break-words text-[15px] leading-5 ${t.done ? 'text-muted line-through' : ''}`}>{t.title}</span>
            {!t.done && <button type="button" aria-label={`Reminder for ${t.title}`} onClick={() => setTiming(t)} className="flex min-h-11 shrink-0 items-center">
              <span className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${t.time ? 'bg-tint' : 'border border-[var(--accent)] text-accent'}`}><Icon name="clock" size={14} />{t.time ? clock(t.time) : 'Remind me'}</span>
            </button>}
            <button type="button" aria-label={`Remove ${t.title}`} onClick={() => save(all.filter((x) => x.id !== t.id))} className="grid size-11 shrink-0 place-items-center text-muted"><Icon name="close" size={16} /></button>
          </li>
        ))}
      </ul>

      {list.length < MAX_TASKS
        ? typing
          ? <input autoFocus aria-label="Add a task" placeholder="Type a task, then press Enter" value={text} maxLength={TASK_MAX} enterKeyHint="send" onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') add() }} onBlur={() => { add(); setTyping(false) }} className="mt-1 h-12 w-full rounded-control bg-tint px-4 outline-none focus:ring-2 focus:ring-accent" />
          : <button type="button" onClick={() => setTyping(true)} className="mt-2 h-12 w-full rounded-control bg-tint font-semibold">Add a task</button>
        : <p className="mt-2 text-sm text-muted">That is {MAX_TASKS}, a full day.</p>}

      {typing && text.trim() && (
        <div role="group" aria-label="Remind me" className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold text-muted">Remind me</span>
          {quickTimes(day === today, new Date()).map((q) => (
            // Keeps the input focused, so the tap is not lost to the blur.
            <button key={q.time} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(q.time)} className="h-10 rounded-full bg-tint px-3 text-[13px] font-semibold">{q.soon ? 'In 1 hour' : clock(q.time)}</button>
          ))}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { const task = add(); if (task) { setTyping(false); setTiming(task) } }} className="h-10 rounded-full border border-[var(--accent)] px-3 text-[13px] font-semibold text-accent">Pick time</button>
        </div>
      )}

      <TimeSheet open={!!timing} onClose={() => setTiming(null)} title="Remind me at" value={timing?.time ?? '09:00'} onSave={setTime} onClear={timing?.time ? () => patch(timing.id, { time: undefined }) : undefined} />
    </section>
  )
}
