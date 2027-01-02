import { useState, type ReactNode } from 'react'
import { Sheet } from '../../components/Sheet'
import { TimeSheet } from '../../components/TimeSheet'
import { addDays } from '../../domain/dates'
import { TASK_MAX } from '../../domain/plan'
import { type Level, type Repeat, type ScheduledTask } from '../../domain/taskSchedule'
import type { DateKey } from '../../domain/types'
import { Calendar, dayLabel } from './Calendar'
import { readTask, type Part } from '../../domain/taskText'
import { newId } from '../habits/ui'

export const clock = (t: string) => new Date(2000, 0, 1, Number(t.slice(0, 2)), Number(t.slice(3))).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

const chip = (on: boolean) => `min-h-11 rounded-full px-3 text-[13px] font-semibold ${on ? 'bg-ink text-on-ink' : 'bg-[var(--line)]'}`
const main = 'h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40'

function Chips<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} className={chip(v === value)} onClick={() => onPick(v)}>{text}</button>)}
    </div>
  )
}

function Row({ name, value, open, onToggle, children }: { name: string; value: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="mt-2 rounded-control bg-tint">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-13 w-full items-center gap-3 px-4 py-2 text-left">
        <span className="flex-1 text-sm text-muted">{name}</span>
        <span className="min-w-0 truncate font-semibold">{value}</span>
        <span aria-hidden="true" className={`text-muted transition-transform ${open ? 'rotate-90' : ''}`}>›</span>
      </button>
      {open && <div className="task-open px-3 pb-3">{children}</div>}
    </div>
  )
}

const HINT: Record<Level, string> = { normal: 'Reminds you once.', important: 'Reminds you the evening before and on the day.', urgent: 'Repeats every 5 minutes, up to 6 times.' }

const LEVELS: [Level, string][] = [['normal', 'Normal'], ['important', 'Important'], ['urgent', 'Urgent']]
const REPEATS: [Repeat, string][] = [['none', 'Never'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']]

/** Adds or edits one task. Mounted only while open, so its fields start fresh each time. */
export function TaskSheet({ task, today, morning, start, marked, onClose, onSave, onDelete }: { task: ScheduledTask | null; today: DateKey; morning: string; start?: DateKey; marked: ReadonlySet<DateKey>; onClose: () => void; onSave: (t: ScheduledTask) => void; onDelete: (t: ScheduledTask) => void }) {
  const [title, setTitle] = useState(task?.title ?? '')
  // null means the person hasn't chosen, so what they typed still counts.
  const [pickedDate, setDate] = useState<DateKey | null>(task?.date ?? null)
  const [pickedTime, setTime] = useState<ScheduledTask['time'] | null>(task ? task.time : null)
  const [level, setLevel] = useState<Level>(task?.level ?? 'normal')
  const [pickedRepeat, setRepeat] = useState<Repeat | null>(task?.repeat ?? null)
  const [skip, setSkip] = useState<ReadonlySet<Part>>(new Set())
  // Only new tasks are read: editing must never reword a title.
  const typed = task ? { title: title.trim() } : readTask(title, today, skip)
  const date = pickedDate ?? typed.date ?? start ?? today
  const time = pickedTime === null ? typed.time : pickedTime
  const repeat = pickedRepeat ?? typed.repeat ?? 'none'
  const found: [Part, string][] = [
    ...(typed.date && pickedDate === null ? [['date', dayLabel(typed.date)] as [Part, string]] : []),
    ...(typed.time && pickedTime === null ? [['time', clock(typed.time)] as [Part, string]] : []),
    ...(typed.repeat && pickedRepeat === null ? [['repeat', REPEATS.find(([v]) => v === typed.repeat)![1]] as [Part, string]] : []),
  ]
  const [note, setNote] = useState(task?.note ?? '')
  const [picking, setPicking] = useState<'date' | 'time' | null>(null)
  const [sure, setSure] = useState(false)
  const [row, setRow] = useState('')
  const toggleRow = (name: string) => () => setRow((r) => (r === name ? '' : name))
  const needsTime = level === 'urgent' && !time
  const ready = !!title.trim() && !needsTime
  const save = () => {
    if (!ready) return
    onSave({ id: task?.id ?? newId(), title: typed.title.slice(0, TASK_MAX), date, level, repeat, day: task && task.date === date ? task.day : Number(date.slice(8)),
      ...(time ? { time } : {}), ...(note.trim() ? { note: note.trim() } : {}), ...(task?.done ? { done: true } : {}) })
    onClose()
  }
  const quick: [string, DateKey][] = [['Today', today], ['Tomorrow', addDays(today, 1)], ['Next week', addDays(today, 7)]]
  const other = !quick.some(([, d]) => d === date)

  return (
    <>
      <Sheet open onClose={picking === 'date' ? () => setPicking(null) : onClose} title={picking === 'date' ? 'Pick a date' : task ? 'Edit task' : 'New task'}
        footer={picking === 'date'
          ? <button type="button" className={main} onClick={() => setPicking(null)}>Choose {dayLabel(date)}</button>
          : <button type="button" className={main} disabled={!ready} onClick={save}>Save task</button>}>
        {picking === 'date' ? <Calendar value={date} today={today} marked={marked} onPick={setDate} /> : (
          <div className="px-1 pb-2 pt-1">
            <input autoFocus={!task} aria-label="Task" placeholder="Pay rent Friday 9am" value={title} maxLength={TASK_MAX} enterKeyHint="done" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }}
              className="h-12 w-full rounded-control bg-tint px-4 outline-none" />
            {found.length > 0 && (
              <div className="task-open mt-2 flex flex-wrap gap-2" aria-label="Read from what you typed">
                {found.map(([part, text]) => <button key={part} type="button" aria-label={`Keep ${text} as words`} className="min-h-11 rounded-full bg-[var(--gold)] px-3 text-[13px] font-semibold text-black" onClick={() => setSkip((s) => new Set(s).add(part))}>{text} ×</button>)}
              </div>
            )}
            <Row name="When" value={quick.find(([, d]) => d === date)?.[0] ?? dayLabel(date)} open={row === 'when'} onToggle={toggleRow('when')}>
              <div role="group" aria-label="When" className="flex flex-wrap gap-2">
                {quick.map(([text, d]) => <button key={text} type="button" aria-pressed={d === date} className={chip(d === date)} onClick={() => setDate(d)}>{text}</button>)}
                <button type="button" aria-pressed={other} className={chip(other)} onClick={() => setPicking('date')}>{other ? dayLabel(date) : 'Pick date'}</button>
              </div>
            </Row>
            <Row name="Time" value={time ? clock(time) : `Morning, ${clock(morning)}`} open={row === 'time' || needsTime} onToggle={toggleRow('time')}>
              <div role="group" aria-label="Time" className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={!time} className={chip(!time)} onClick={() => setTime(undefined)}>Morning, {clock(morning)}</button>
                <button type="button" aria-pressed={!!time} className={chip(!!time)} onClick={() => setPicking('time')}>{time ? clock(time) : 'Pick a time'}</button>
              </div>
            </Row>
            <Row name="Importance" value={LEVELS.find(([v]) => v === level)![1]} open={row === 'level'} onToggle={toggleRow('level')}>
              <Chips label="How important?" value={level} onPick={setLevel} options={LEVELS} />
            </Row>
            <p className="mt-1 px-1 text-[13px] text-muted" role="status">{needsTime ? 'Urgent tasks need a time.' : HINT[level]}</p>
            <Row name="Repeat" value={REPEATS.find(([v]) => v === repeat)![1]} open={row === 'repeat'} onToggle={toggleRow('repeat')}>
              <Chips label="Repeat" value={repeat} onPick={setRepeat} options={REPEATS} />
            </Row>
            <Row name="Note" value={note.trim() || 'Add'} open={row === 'note'} onToggle={toggleRow('note')}>
              <textarea aria-label="Note" placeholder="Anything to remember" value={note} maxLength={300} rows={3} onChange={(e) => setNote(e.target.value)} className="w-full resize-none rounded-control bg-[var(--line)] px-4 py-3" />
            </Row>
            {task && <button type="button" className="min-h-11 w-full font-semibold text-danger" onClick={() => setSure(true)}>Delete task</button>}
          </div>
        )}
      </Sheet>
      <TimeSheet open={picking === 'time'} onClose={() => setPicking(null)} title="Remind me at" value={time ?? '09:00'} onSave={(t) => setTime(t)} />
      {task && (
        <Sheet open={sure} onClose={() => setSure(false)} title="Delete this task?" size="auto"
          footer={<div className="grid gap-1">
            <button type="button" className="h-14 w-full rounded-control bg-[var(--danger)] font-semibold text-on-ink" onClick={() => { onDelete(task); onClose() }}>Delete</button>
            <button type="button" className="min-h-11 font-semibold" onClick={() => setSure(false)}>Keep it</button>
          </div>}>
          <p className="text-muted">{task.repeat === 'none' ? `“${task.title}” will be removed.` : `“${task.title}” will be removed and will stop repeating.`}</p>
        </Sheet>
      )}
    </>
  )
}
