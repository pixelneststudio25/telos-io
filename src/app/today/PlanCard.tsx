import { useState } from 'react'
import { TimeSheet } from '../../components/TimeSheet'
import { useToast } from '../../components/Toast'
import { addDays } from '../../domain/dates'
import { addTask, carryOver, dayTasks, letGo, liveTasks, MAX_TASKS, TASK_MAX } from '../../domain/plan'
import type { DateKey, PlanTask } from '../../domain/types'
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

  const add = () => { if (text.trim()) { save(addTask(all, day, text, newId())); setText('') } }
  const toggle = (t: PlanTask) => {
    patch(t.id, { done: !t.done })
    haptic(settings.haptics, 'tick')
    if (!t.done) playSound(settings.sound, 'complete')
  }
  const setTime = (time: string) => {
    if (!timing) return
    patch(timing.id, { time })
    if (!settings.remindersOn) void turnOnReminders(store).then((p) => toast({ message: reminderToast(p) })).catch(() => {})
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
            {!t.done && <button type="button" aria-label={`Reminder for ${t.title}`} onClick={() => setTiming(t)} className="flex min-h-11 shrink-0 items-center gap-1 px-2 text-[13px] font-semibold text-muted">
              <Icon name="clock" size={16} />{t.time && clock(t.time)}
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

      <TimeSheet open={!!timing} onClose={() => setTiming(null)} title="Remind me at" value={timing?.time ?? '09:00'} onSave={setTime} />
    </section>
  )
}
