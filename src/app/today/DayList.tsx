import { useEffect, useRef, useState } from 'react'
import { LayoutGroup, m, useReducedMotion } from 'motion/react'
import { Collapsible } from '../../components/Collapsible'
import { Icon } from '../../icons'
import { spring } from '../../motion/tokens'
import { sectionRows, timerSeconds, type Access, type DayView, type Row } from '../../domain/today'
import type { TimerState } from '../../domain/types'
import { HabitRow, type RowApi, type RowVariant } from './HabitRow'

/** How long a finished row stays put while its check draws, before it sinks to Done. */
export const SINK_DELAY = 450

interface Props {
  view: DayView; date: string; today: string; access: Access; nowHour: number; nowMs: number
  timer: TimerState | null; api: RowApi; shieldsLeft: number
}

/**
 * Now / Later today / Done. The first open Now row is the "Up next" hero (today only). Later is a flat, compact list.
 * Done starts collapsed on every visit. Keyed by date, so each day starts settled.
 */
export function DayList(p: Props) {
  const { view } = p
  const reduced = useReducedMotion()
  const [settled, setSettled] = useState(() => new Set(view.rows.filter((r) => r.state !== 'open').map((r) => r.habit.id)))
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const [doneOpen, setDoneOpen] = useState(false)

  useEffect(() => {
    for (const r of view.rows) {
      const id = r.habit.id
      if (r.state === 'open') {
        clearTimeout(timers.current.get(id)); timers.current.delete(id)
        if (settled.has(id)) setSettled((s) => { const n = new Set(s); n.delete(id); return n })
      } else if (!settled.has(id) && !timers.current.has(id)) {
        timers.current.set(id, setTimeout(() => { timers.current.delete(id); setSettled((s) => new Set(s).add(id)) }, SINK_DELAY))
      }
    }
  }, [view.rows, settled])
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current.clear() }, [])

  const isToday = p.date === p.today
  const heroOn = isToday && p.access === 'editable'
  const g = sectionRows(view.rows, p.nowHour, isToday, (r) => settled.has(r.habit.id))
  const heroId = heroOn ? g.hero?.habit.id : undefined
  const dayComplete = view.total > 0 && view.done === view.total

  const renderRow = (r: Row, variant: RowVariant, rise = false) => {
    const t = p.timer
    const running = !!t && t.habitId === r.habit.id && t.date === p.date
    return (
      <HabitRow key={r.habit.id} row={r} date={p.date} access={p.access} api={p.api} isToday={isToday} shieldsLeft={p.shieldsLeft}
        nowHour={p.nowHour} variant={variant} rise={rise}
        seconds={r.habit.type === 'timer' ? timerSeconds(r.log, t, r.habit.id, p.date, p.nowMs) : 0} running={running} />
    )
  }
  const stagger = { hidden: {}, show: { transition: { staggerChildren: reduced ? 0 : 0.05 } } }

  return (
    <LayoutGroup id={p.date}>
      <section aria-label="Now">
        <Heading title="Now" right={g.now.length > 0 ? `${g.now.length} to do` : undefined} />
        {g.now.length > 0
          ? <ul className="m-0 p-0">{g.now.map((r) => renderRow(r, r.habit.id === heroId ? 'hero' : 'normal'))}</ul>
          : <p className="mb-2 mt-1 text-sm text-muted">{dayComplete ? 'Day complete. Rest well.' : 'Nothing due right now. Enjoy the space.'}</p>}
      </section>

      {g.later.length > 0 && (
        <section aria-label="Later today" className="mt-2">
          <Heading title="Later today" right={String(g.later.length)} />
          <ul className="m-0 p-0">{g.later.map((r) => renderRow(r, 'compact'))}</ul>
        </section>
      )}

      {g.done.length > 0 && (
        <section aria-label="Done" className="mt-2">
          <Heading title="Done" right={String(g.done.length)} open={doneOpen} onToggle={() => setDoneOpen((o) => !o)} controls="done-list" />
          <Collapsible open={doneOpen} id="done-list">
            <m.ul className="m-0 p-0 opacity-80" variants={stagger} initial="hidden" animate="show">{g.done.map((r) => renderRow(r, 'normal', true))}</m.ul>
          </Collapsible>
        </section>
      )}
    </LayoutGroup>
  )
}

/** Section header: Newsreader title, sticky under the compact bar with a soft blur band that spans the page width. */
function Heading({ title, right, open, onToggle, controls }: { title: string; right?: string; open?: boolean; onToggle?: () => void; controls?: string }) {
  const body = (
    <>
      <span className="serif text-[20px] leading-7">{title}</span>
      {(right || onToggle) && (
        <span className="flex items-center gap-1 text-[13px] font-medium text-muted">
          {right}
          {onToggle && <m.span aria-hidden="true" animate={{ rotate: open ? 180 : 0 }} transition={spring.soft} className="grid"><Icon name="chevronDown" size={18} /></m.span>}
        </span>
      )}
    </>
  )
  const band = 'sticky top-[calc(var(--safe-t)+46px)] z-[2] -mx-5 mb-1 mt-4 bg-[color-mix(in_srgb,var(--bg)_80%,transparent)] px-5 backdrop-blur-[10px]'
  return (
    <h2 className={`m-0 ${band}`}>
      {onToggle ? (
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={controls} className="flex min-h-12 w-full items-center justify-between text-left">{body}</button>
      ) : <span className="flex min-h-11 items-center justify-between">{body}</span>}
    </h2>
  )
}
