import { useEffect, useRef, useState } from 'react'
import { LayoutGroup, m } from 'motion/react'
import { Collapsible } from '../../components/Collapsible'
import { Icon } from '../../icons'
import { spring } from '../../motion/tokens'
import { FLAT_LIMIT, groupRows, orderRows, timerSeconds, type Access, type Block, type DayView, type Row } from '../../domain/today'
import type { Data, TimerState } from '../../domain/types'
import { HabitRow, type RowApi } from './HabitRow'
import type { Side } from '../../components/SwipeRow'

/** How long a finished row stays put while its check draws, before it sinks to Done. */
export const SINK_DELAY = 450
const blockName = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' } as const

interface Props {
  view: DayView; date: string; today: string; access: Access; nowBlock: Block; nowMs: number
  timer: TimerState | null; data: Data; api: RowApi; shieldsLeft: number
  /** Habit count of the whole day, so pulling one row out into the next-up card never changes the layout. */
  fullCount?: number
  openRow: { id: string; side: Side } | null; setOpenRow: (o: { id: string; side: Side } | null) => void
}

/** Now / Later today / Done. Up to six habits it is one calm list with no headings. Keyed by date, so each day starts settled. */
export function DayList(p: Props) {
  const { view } = p
  const [settled, setSettled] = useState(() => new Set(view.rows.filter((r) => r.state !== 'open').map((r) => r.habit.id)))
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const [doneOpen, setDoneOpen] = useState(true)
  const [laterOpen, setLaterOpen] = useState<Record<string, boolean>>({})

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

  const isSettled = (r: Row) => settled.has(r.habit.id)
  const isToday = p.date === p.today
  const flat = !isToday || (p.fullCount ?? view.rows.length) <= FLAT_LIMIT

  const renderRow = (r: Row) => {
    const t = p.timer
    const running = !!t && t.habitId === r.habit.id && t.date === p.date
    return (
      <HabitRow key={r.habit.id} row={r} date={p.date} access={p.access} api={p.api} isToday={isToday} shieldsLeft={p.shieldsLeft}
        open={p.openRow?.id === r.habit.id ? p.openRow.side : null}
        onOpen={(s) => p.setOpenRow(s ? { id: r.habit.id, side: s } : null)}
        seconds={r.habit.type === 'timer' ? timerSeconds(r.log, t, r.habit.id, p.date, p.nowMs) : 0} running={running} />
    )
  }

  if (flat) {
    const ordered = orderRows(view.rows)
    const rows = [...ordered.filter((r) => r.state === 'open' || !isSettled(r)), ...ordered.filter((r) => r.state !== 'open' && isSettled(r))]
    return <LayoutGroup id={p.date}><ul className="m-0 p-0">{rows.map(renderRow)}</ul></LayoutGroup>
  }

  const g = groupRows(view.rows, p.nowBlock, isSettled)
  return (
    <LayoutGroup id={p.date}>
      {g.now.length > 0 && (
        <section aria-label="Now">
          <Heading title="Now" count={g.now.length} />
          <ul className="m-0 p-0">{g.now.map(renderRow)}</ul>
        </section>
      )}
      {g.now.length === 0 && g.later.length > 0 && <p className="mb-3 mt-6 text-muted">Nothing for right now. What’s next is below.</p>}
      {g.later.length > 0 && (
        <section aria-label="Later today" className="mt-2">
          <Heading title="Later today" />
          {g.later.map((b) => {
            const open = !!laterOpen[b.block]
            return (
              <div key={b.block}>
                <m.button layout="position" type="button" onClick={() => setLaterOpen((s) => ({ ...s, [b.block]: !open }))} aria-expanded={open}
                  className="mb-2 flex min-h-12 w-full items-center justify-between rounded-card bg-tint px-4 text-left text-[15px]">
                  <span><span className="font-medium">{blockName[b.block]}</span><span className="text-muted"> · {b.rows.length} {b.rows.length === 1 ? 'habit' : 'habits'}</span></span>
                  <m.span animate={{ rotate: open ? 180 : 0 }} transition={spring.soft} className="grid text-muted"><Icon name="chevronDown" size={20} /></m.span>
                </m.button>
                <Collapsible open={open}><ul className="m-0 p-0">{b.rows.map(renderRow)}</ul></Collapsible>
              </div>
            )
          })}
        </section>
      )}
      {g.done.length > 0 && (
        <section aria-label="Done" className="mt-2 opacity-80">
          <Heading title="Done" count={g.done.length} open={doneOpen} onToggle={() => setDoneOpen((o) => !o)} />
          <Collapsible open={doneOpen}><ul className="m-0 p-0">{g.done.map(renderRow)}</ul></Collapsible>
        </section>
      )}
    </LayoutGroup>
  )
}

function Heading({ title, count, open, onToggle }: { title: string; count?: number; open?: boolean; onToggle?: () => void }) {
  const inner = (
    <>
      <span className="text-[15px] font-semibold uppercase tracking-[0.06em] text-muted">{title}</span>
      {count !== undefined && <span className="ml-2 text-[15px] tabular-nums text-muted">{count}</span>}
    </>
  )
  return (
    <m.div layout="position" className="mb-2 mt-6 flex min-h-8 items-center justify-between">
      {onToggle ? (
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between text-left">
          <span>{inner}</span>
          <m.span animate={{ rotate: open ? 180 : 0 }} transition={spring.soft} className="grid text-muted"><Icon name="chevronDown" size={20} /></m.span>
        </button>
      ) : <h2 className="m-0">{inner}</h2>}
    </m.div>
  )
}
