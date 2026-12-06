import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { LayoutGroup, m, useReducedMotion } from 'motion/react'
import { Collapsible } from '../../components/Collapsible'
import { Icon } from '../../icons'
import { spring } from '../../motion/tokens'
import { FIRST_HINT } from '../../lib/firstRun'
import { useNow } from '../../hooks/useNow'
import { sectionRows, timerSeconds, type Access, type DayView, type Row } from '../../domain/today'
import type { TimerState } from '../../domain/types'
import { HabitRow, type RowApi, type RowVariant } from './HabitRow'

/** How long a finished row stays put while its check draws, before it sinks to Done. */
export const SINK_DELAY = 450

interface Props {
  view: DayView; date: string; today: string; access: Access; nowHour: number
  timer: TimerState | null; api: RowApi; shieldsLeft: number
  /** Show the one-time "tap the circle" hint under the first row. A tap on it dismisses it. */
  hint?: boolean; onHint?: () => void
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
  const [pulse, setPulse] = useState(0)
  // Fly-to-Done: when a habit is finished while Done is collapsed, a ghost of the row flies to the Done header.
  const seen = useRef(new Map(view.rows.map((r) => [r.habit.id, r.state])))
  const awaiting = useRef(new Set<string>())
  const pending = useRef(new Map<string, { rect: DOMRect; node: HTMLElement }>())
  const ghosts = useRef(new Set<HTMLElement>())
  const doneOpenRef = useRef(doneOpen)
  doneOpenRef.current = doneOpen

  useEffect(() => {
    for (const r of view.rows) {
      const id = r.habit.id
      const was = seen.current.get(id)
      if (r.state === 'done' && was !== undefined && was !== 'done') {
        awaiting.current.add(id)
        // The row is still in Now (it sinks after SINK_DELAY), so this is its real, visible position.
        const li = document.querySelector<HTMLElement>(`[data-habit="${CSS.escape(id)}"]`)
        if (li && !doneOpenRef.current && !reduced) pending.current.set(id, { rect: li.getBoundingClientRect(), node: li.cloneNode(true) as HTMLElement })
      } else if (r.state === 'open') { awaiting.current.delete(id); pending.current.delete(id) }
      seen.current.set(id, r.state)
    }
  }, [view.rows, reduced])

  useLayoutEffect(() => {
    for (const id of [...awaiting.current]) {
      if (!settled.has(id)) continue
      awaiting.current.delete(id)
      const p = pending.current.get(id)
      pending.current.delete(id)
      if (p && flyToDone(p.rect, p.node, ghosts.current, () => setPulse((n) => n + 1))) continue
      setPulse((n) => n + 1)
    }
  }, [settled])
  useEffect(() => { const g = ghosts.current; return () => { g.forEach((n) => n.remove()); g.clear() } }, [])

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
    const rowProps = { row: r, date: p.date, access: p.access, api: p.api, isToday, shieldsLeft: p.shieldsLeft, nowHour: p.nowHour, variant, rise }
    // Only the running row ticks every second; every other row is memoised and stays still.
    return running
      ? <LiveRow key={r.habit.id} {...rowProps} timer={t} running />
      : <HabitRow key={r.habit.id} {...rowProps} seconds={r.habit.type === 'timer' ? timerSeconds(r.log, null, r.habit.id, p.date, 0) : 0} running={false} />
  }
  const stagger = { hidden: {}, show: { transition: { staggerChildren: reduced ? 0 : 0.05 } } }

  return (
    <LayoutGroup id={p.date}>
      <section aria-label="Now">
        <Heading title="Now" right={g.now.length > 0 ? `${g.now.length} to do` : undefined} />
        {g.now.length > 0
          ? <ul className="m-0 p-0">{g.now.flatMap((r, i) => {
              const row = renderRow(r, r.habit.id === heroId ? 'hero' : 'normal')
              return p.hint && i === 0 ? [row, <FirstHint key="first-hint" onDismiss={() => p.onHint?.()} />] : [row]
            })}</ul>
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
          <Heading title="Done" right={String(g.done.length)} pulse={pulse} reduced={!!reduced} open={doneOpen} onToggle={() => setDoneOpen((o) => !o)} controls="done-list" />
          <Collapsible open={doneOpen} id="done-list">
            <m.ul className="m-0 p-0 opacity-80" variants={stagger} initial="hidden" animate="show">{g.done.map((r) => renderRow(r, 'normal', true))}</m.ul>
          </Collapsible>
        </section>
      )}
    </LayoutGroup>
  )
}

/** One quiet line under the first habit. Fades in after the row has settled. */
function FirstHint({ onDismiss }: { onDismiss: () => void }) {
  return (
    <m.li initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.3 }} className="list-none">
      <button type="button" onClick={onDismiss} data-testid="first-hint" className="flex min-h-12 w-full items-center px-1 text-left text-sm font-medium text-accent-text">{FIRST_HINT}</button>
    </m.li>
  )
}

const FLY_EASE = 'cubic-bezier(.2,.8,.2,1)'

/** Flies a clone of a finished row to the Done label. Returns false when it cannot (no Web Animations, no target). */
function flyToDone(rect: DOMRect, node: HTMLElement, ghosts: Set<HTMLElement>, done: () => void): boolean {
  const label = document.querySelector('[data-done-label]')
  if (!label || typeof node.animate !== 'function') return false
  const to = label.getBoundingClientRect()
  const dx = to.left + to.width / 2 - (rect.left + rect.width / 2)
  const dy = to.top + to.height / 2 - (rect.top + rect.height / 2)
  node.removeAttribute('data-habit')
  node.setAttribute('aria-hidden', 'true')
  node.setAttribute('inert', '')
  node.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;margin:0;pointer-events:none;z-index:100;transform-origin:center;list-style:none`
  document.body.appendChild(node)
  ghosts.add(node)
  const end = () => { node.remove(); ghosts.delete(node) }
  const anim = node.animate([
    { transform: 'none', opacity: 1 },
    { offset: 0.35, transform: `translate(${dx * 0.4}px, ${dy * 0.15}px) scale(.85)`, opacity: 0.95 },
    { transform: `translate(${dx}px, ${dy}px) scale(.1)`, opacity: 0 },
  ], { duration: 560, easing: FLY_EASE })
  anim.onfinish = () => { end(); done() }
  anim.oncancel = end
  return true
}

/** A running timer's row: the only row that re-renders each second. */
function LiveRow({ timer, ...rest }: Omit<ComponentProps<typeof HabitRow>, 'seconds'> & { timer: TimerState }) {
  const now = useNow(1000)
  return <HabitRow {...rest} seconds={timerSeconds(rest.row.log, timer, rest.row.habit.id, rest.date, now)} />
}

/** Section header: Newsreader title, sticky under the compact bar with a soft blur band that spans the page width. */
function Heading({ title, right, open, onToggle, controls, pulse = 0, reduced = false }: { title: string; right?: string; open?: boolean; onToggle?: () => void; controls?: string; pulse?: number; reduced?: boolean }) {
  const band = useRef<HTMLHeadingElement>(null)
  const count = useRef<HTMLSpanElement>(null)
  // The Done header flashes and its count pops when a habit lands in it.
  useEffect(() => {
    if (pulse === 0) return
    if (typeof band.current?.animate === 'function') band.current.animate([{ backgroundColor: 'color-mix(in srgb, var(--accent) 28%, transparent)' }, { backgroundColor: 'transparent' }], { duration: 900, easing: FLY_EASE })
    if (typeof count.current?.animate === 'function') {
      count.current.animate(reduced
        ? [{ color: 'var(--accent-text)' }, { color: 'inherit' }]
        : [{ transform: 'scale(1.6)', color: 'var(--accent-text)' }, { transform: 'scale(1)', color: 'inherit' }], { duration: 500, easing: 'cubic-bezier(.34,1.2,.5,1)' })
    }
  }, [pulse, reduced])
  const body = (
    <>
      <span data-done-label={onToggle ? '' : undefined} className="serif text-[20px] leading-7">{title}</span>
      {(right || onToggle) && (
        <span className="flex items-center gap-1 text-[13px] font-medium text-muted">
          <span ref={count} className="inline-block tabular-nums">{right}</span>
          {onToggle && <m.span aria-hidden="true" animate={{ rotate: open ? 180 : 0 }} transition={spring.soft} className="grid"><Icon name="chevronDown" size={18} /></m.span>}
        </span>
      )}
    </>
  )
  const cls = 'sticky top-[calc(var(--safe-t)+46px)] z-[2] -mx-5 mb-1 mt-4 bg-[color-mix(in_srgb,var(--bg)_80%,transparent)] px-5 backdrop-blur-[10px]'
  return (
    <h2 ref={band} className={`m-0 ${cls}`}>
      {onToggle ? (
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={controls} className="flex min-h-12 w-full items-center justify-between text-left">{body}</button>
      ) : <span className="flex min-h-11 items-center justify-between">{body}</span>}
    </h2>
  )
}
