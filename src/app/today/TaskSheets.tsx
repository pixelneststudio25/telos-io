import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { TimeSheet } from '../../components/TimeSheet'
import { addDays } from '../../domain/dates'
import { TASK_MAX } from '../../domain/plan'
import { canSchedule, type Level, type Repeat, type ScheduledTask } from '../../domain/taskSchedule'
import type { DateKey } from '../../domain/types'
import { newId } from '../habits/ui'

const utc = (d: DateKey) => new Date(`${d}T00:00:00Z`)
export const dayLabel = (d: DateKey) => utc(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
export const clock = (t: string) => new Date(2000, 0, 1, Number(t.slice(0, 2)), Number(t.slice(3))).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

const chip = (on: boolean) => `min-h-11 rounded-full px-3 text-[13px] font-semibold disabled:opacity-35 ${on ? 'bg-ink text-on-ink' : 'bg-tint'}`
const main = 'h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40'

function Chips<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="mt-3">
      <p className="mb-1 text-[13px] font-semibold">{label}</p>
      <div className="flex flex-wrap gap-2">{options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} className={chip(v === value)} onClick={() => onPick(v)}>{text}</button>)}</div>
    </div>
  )
}

function Calendar({ value, today, onPick }: { value: DateKey; today: DateKey; onPick: (d: DateKey) => void }) {
  const [month, setMonth] = useState(value.slice(0, 7))
  const first = `${month}-01` as DateKey
  const [y, mo] = month.split('-').map(Number)
  const blanks = (utc(first).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  const shift = (by: number) => setMonth(new Date(Date.UTC(y, mo - 1 + by, 1)).toISOString().slice(0, 7))
  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" disabled={month <= today.slice(0, 7)} className={chip(false)} onClick={() => shift(-1)}>‹</button>
        <p className="serif text-[20px]">{utc(first).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
        <button type="button" aria-label="Next month" disabled={month >= addDays(today, 366).slice(0, 7)} className={chip(false)} onClick={() => shift(1)}>›</button>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="text-[12px] font-semibold text-muted">{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}` as DateKey
          return <button key={d} type="button" aria-label={dayLabel(d)} aria-pressed={d === value} disabled={!canSchedule(d, today)} onClick={() => onPick(d)}
            className={`mx-auto grid aspect-square w-full max-w-11 place-items-center rounded-full text-sm disabled:opacity-30 ${d === value ? 'bg-ink text-on-ink' : d === today ? 'border border-[var(--accent)]' : ''}`}>{i + 1}</button>
        })}
      </div>
    </div>
  )
}

const HINT: Record<Level, string> = { normal: 'Reminds you once.', important: 'Reminds you the evening before and on the day.', urgent: 'Repeats every 5 minutes, up to 6 times.' }

/** Adds or edits one task. Mounted only while open, so its fields start fresh each time. */
export function TaskSheet({ task, today, morning, onClose, onSave, onDelete }: { task: ScheduledTask | null; today: DateKey; morning: string; onClose: () => void; onSave: (t: ScheduledTask) => void; onDelete: (t: ScheduledTask) => void }) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [date, setDate] = useState<DateKey>(task?.date ?? today)
  const [time, setTime] = useState(task?.time)
  const [level, setLevel] = useState<Level>(task?.level ?? 'normal')
  const [repeat, setRepeat] = useState<Repeat>(task?.repeat ?? 'none')
  const [note, setNote] = useState(task?.note ?? '')
  const [picking, setPicking] = useState<'date' | 'time' | null>(null)
  const [sure, setSure] = useState(false)
  const needsTime = level === 'urgent' && !time
  const ready = !!title.trim() && !needsTime
  const save = () => {
    if (!ready) return
    onSave({ id: task?.id ?? newId(), title: title.trim().slice(0, TASK_MAX), date, level, repeat, day: task && task.date === date ? task.day : Number(date.slice(8)),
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
        {picking === 'date' ? <Calendar value={date} today={today} onPick={setDate} /> : (
          <div className="pb-2">
            <input autoFocus={!task} aria-label="Task" placeholder="What needs doing?" value={title} maxLength={TASK_MAX} enterKeyHint="done" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }}
              className="h-12 w-full rounded-control bg-tint px-4 outline-none" />
            <div role="group" aria-label="When" className="mt-3">
              <p className="mb-1 text-[13px] font-semibold">When</p>
              <div className="flex flex-wrap gap-2">
                {quick.map(([text, d]) => <button key={text} type="button" aria-pressed={d === date} className={chip(d === date)} onClick={() => setDate(d)}>{text}</button>)}
                <button type="button" aria-pressed={other} className={chip(other)} onClick={() => setPicking('date')}>{other ? dayLabel(date) : 'Pick date'}</button>
              </div>
            </div>
            <div role="group" aria-label="Time" className="mt-3">
              <p className="mb-1 text-[13px] font-semibold">Time</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={!time} className={chip(!time)} onClick={() => setTime(undefined)}>Morning, {clock(morning)}</button>
                <button type="button" aria-pressed={!!time} className={chip(!!time)} onClick={() => setPicking('time')}>{time ? clock(time) : 'Pick a time'}</button>
              </div>
            </div>
            <Chips label="How important?" value={level} onPick={setLevel} options={[['normal', 'Normal'], ['important', 'Important'], ['urgent', 'Urgent']]} />
            <p className="mt-1 text-[13px] text-muted" role="status">{needsTime ? 'Urgent tasks need a time.' : HINT[level]}</p>
            <Chips label="Repeat" value={repeat} onPick={setRepeat} options={[['none', 'Never'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']]} />
            <textarea aria-label="Note" placeholder="Add a note (optional)" value={note} maxLength={300} rows={2} onChange={(e) => setNote(e.target.value)} className="mt-3 w-full resize-none rounded-control bg-tint px-4 py-3 outline-none" />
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
