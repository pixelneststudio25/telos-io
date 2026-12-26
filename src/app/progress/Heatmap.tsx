import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from '../../icons'
import { dayDetail, overallHeatmap, type HeatCell } from '../../domain/progress'
import type { Data, DateKey } from '../../domain/types'
import { duration, ease } from '../../motion/tokens'
import { cellLabel, dayTitle, daySummary, heatmapCopy } from './copy'
import { lastLiveIndex, monthLabels, neighbor, weekdayLabels } from './heatmapLayout'

const SWEEP_STEP = 0.008
const SWEEP_CAP = 0.6
const POPOVER_W = 264

/** Gold is earned: only a day with every habit done. Everything else is a calm accent ramp. */
function fill(c: HeatCell): string {
  if (c.state === 'perfect') return 'bg-gold'
  if (c.state === 'none') return 'bg-[color-mix(in_srgb,var(--muted)_13%,var(--surface))]'
  if (c.level === 0) return 'bg-[color-mix(in_srgb,var(--muted)_34%,var(--surface))]'
  if (c.level === 1) return 'bg-[color-mix(in_srgb,var(--progress)_58%,var(--surface))]'
  return 'bg-[color-mix(in_srgb,var(--progress)_100%,var(--surface))]'
}
const swatch: Record<string, string> = {
  none: 'bg-[color-mix(in_srgb,var(--muted)_13%,var(--surface))]',
  l0: 'bg-[color-mix(in_srgb,var(--muted)_34%,var(--surface))]',
  l1: 'bg-[color-mix(in_srgb,var(--progress)_58%,var(--surface))]',
  l2: 'bg-[color-mix(in_srgb,var(--progress)_100%,var(--surface))]',
}

interface Anchor { left: number; top?: number; bottom?: number; width: number; origin: string }

export function Heatmap({ data, today }: { data: Data; today: DateKey }) {
  const reduced = useReducedMotion()
  const cells = useMemo(() => overallHeatmap(data, today), [data, today])
  const months = useMemo(() => monthLabels(cells), [cells])
  const rows = weekdayLabels(data.settings.weekStart)
  const last = lastLiveIndex(cells)
  const [active, setActive] = useState(last)
  const [open, setOpen] = useState<number | null>(null)
  const [anchor, setAnchor] = useState<Anchor>({ left: 0, top: 0, width: POPOVER_W, origin: 'top' })
  const wrap = useRef<HTMLDivElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const detail = useMemo(() => (open === null ? null : dayDetail(data, cells[open].date, today)), [open, cells, data, today])

  const close = useCallback((returnFocus: boolean) => {
    if (open !== null && returnFocus) refs.current[open]?.focus({ preventScroll: true })
    setOpen(null)
  }, [open])

  const show = (index: number) => {
    if (open === index) { close(true); return }
    const el = refs.current[index]
    const box = wrap.current
    if (el && box) {
      const width = Math.min(POPOVER_W, box.clientWidth)
      const left = Math.max(0, Math.min(box.clientWidth - width, el.offsetLeft + el.offsetWidth / 2 - width / 2))
      const below = index % 7 <= 3
      setAnchor(below
        ? { left, top: el.offsetTop + el.offsetHeight + 4, width, origin: 'top' }
        : { left, bottom: box.clientHeight - el.offsetTop + 4, width, origin: 'bottom' })
    }
    setActive(index)
    setOpen(index)
  }

  // Focus moves into the popover when it opens.
  useEffect(() => { if (open !== null) pop.current?.focus({ preventScroll: true }) }, [open])

  // A tap or click outside closes it without stealing focus.
  useEffect(() => {
    if (open === null) return
    const onDown = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) close(false) }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open, close])

  const onWrapKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && open !== null) { e.stopPropagation(); close(true) }
  }
  const onCellKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = neighbor(cells, index, e.key)
    if (next === null) return
    e.preventDefault()
    setActive(next)
    refs.current[next]?.focus()
  }

  const fade = { duration: duration.feedback }
  return (
    <section aria-labelledby="heatmap-title" className="rounded-card bg-surface p-4" data-testid="progress-heatmap">
      <h2 id="heatmap-title" className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{heatmapCopy.title}</h2>
      <div ref={wrap} className="relative mt-3" onKeyDown={onWrapKey}>
        <div className="ml-7 grid h-5 grid-cols-12 text-[11px] leading-5 text-muted" aria-hidden="true">
          {months.map((mo) => <span key={mo.col} className="whitespace-nowrap" style={{ gridColumnStart: mo.col + 1 }}>{mo.label}</span>)}
        </div>
        <div className="flex">
          <div className="grid w-7 shrink-0 grid-rows-7 text-[11px] text-muted" aria-hidden="true">
            {rows.map((label, i) => <span key={i} className="flex items-center">{label}</span>)}
          </div>
          <div role="group" aria-label={heatmapCopy.group} className="grid min-w-0 flex-1 grid-flow-col grid-rows-7">
            {cells.map((c, i) => {
              if (c.state === 'future') return <span key={c.date} aria-hidden="true" className="aspect-square" />
              const delay = reduced ? 0 : Math.min(SWEEP_CAP, (Math.floor(i / 7) + (i % 7)) * SWEEP_STEP)
              return (
                <button key={c.date} ref={(n) => { refs.current[i] = n }} type="button" aria-label={cellLabel(c)} aria-haspopup="dialog" aria-expanded={open === i}
                  data-date={c.date} data-state={c.state} tabIndex={active === i ? 0 : -1}
                  onClick={() => show(i)} onKeyDown={(e) => onCellKey(e, i)} className="relative aspect-square min-w-0 outline-none">
                  <m.span aria-hidden="true" className={`absolute inset-[1.5px] rounded-[4px] ${fill(c)} ${c.today ? 'ring-2 ring-ink/50' : ''} ${open === i ? 'ring-2 ring-ink' : ''}`}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}
                    transition={reduced ? fade : { duration: 0.2, ease: ease.out, delay }} />
                </button>
              )
            })}
          </div>
        </div>
        <AnimatePresence>
          {open !== null && detail && (
            <m.div key="popover" ref={pop} role="dialog" aria-label={dayTitle(detail.date)} tabIndex={-1} data-testid="heatmap-popover"
              className="absolute z-20 max-h-[60dvh] overflow-y-auto rounded-card bg-bg p-4 pr-3 shadow-[var(--shadow-float)] outline-none ring-1 ring-[var(--line)]"
              style={{ left: anchor.left, top: anchor.top, bottom: anchor.bottom, width: anchor.width, transformOrigin: anchor.origin }}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              transition={reduced ? fade : { duration: 0.2, ease: ease.out }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="serif text-[19px] leading-6">{dayTitle(detail.date)}</h3>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[15px] leading-5 text-muted">
                    {detail.perfect && <i aria-hidden="true" className="size-2 shrink-0 rounded-full bg-gold" />}{daySummary(detail)}
                  </p>
                </div>
                <button type="button" onClick={() => close(true)} aria-label={heatmapCopy.close} className="-mr-1 -mt-3 grid size-12 shrink-0 place-items-center text-muted"><Icon name="close" /></button>
              </div>
              {detail.notes.length > 0 && (
                <ul className="mt-2 space-y-2 border-t border-[var(--line)] pt-3">
                  {detail.notes.slice(0, 4).map((n, i) => (
                    <li key={i} className="text-[14px] leading-5">
                      {n.label && <span className="block text-[12px] font-semibold text-muted">{n.label}</span>}
                      <span className="line-clamp-4 whitespace-pre-wrap break-words">{n.text}</span>
                    </li>
                  ))}
                  {detail.notes.length > 4 && <li className="text-[12px] text-muted">+{detail.notes.length - 4} more</li>}
                </ul>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted" aria-hidden="true">
        <span className="flex items-center gap-1">{heatmapCopy.legendLess}
          {(['none', 'l0', 'l1', 'l2'] as const).map((k) => <i key={k} className={`size-2.5 rounded-[3px] ${swatch[k]}`} />)}
          {heatmapCopy.legendMore}</span>
        <span className="flex items-center gap-1"><i className="size-2.5 rounded-[3px] bg-gold" />{heatmapCopy.legendPerfect}</span>
      </div>
    </section>
  )
}
