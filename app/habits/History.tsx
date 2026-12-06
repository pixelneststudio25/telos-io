import { useMemo, useState } from 'react'
import { Icon } from '../../icons'
import { buildHeatGrid, buildMonthGrid, DAY_STATE_LABEL, MONTHS_BACK, weekdayLetters, type GridCell } from '../../domain/habitsView'
import type { Ctx } from '../../domain/schedule'
import { fromKey } from '../../domain/dates'
import type { DateKey, Habit } from '../../domain/types'
import { chip, Segmented, surface } from './ui'

const cellLabel = (c: GridCell) => `${new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(fromKey(c.key))}: ${DAY_STATE_LABEL[c.state]}`
const inactive = (c: GridCell) => c.state === 'pre' || c.state === 'fut'

const LEGEND: { cls: string; label: string }[] = [{ cls: 'hs-done', label: 'Done' }, { cls: 'hs-miss', label: 'Missed' }, { cls: 'hs-skip', label: 'Skipped' }, { cls: 'hs-off', label: 'Off day' }]

/** Heatmap (12 weeks, Monday or Sunday first) and a month calendar, sharing one state palette. */
export function History({ habit, ctx, today, weekStart, onPick }: { habit: Habit; ctx: Ctx; today: DateKey; weekStart: 0 | 1; onPick: (key: DateKey) => void }) {
  const [view, setView] = useState<'heat' | 'month'>('heat')
  const [offset, setOffset] = useState(0)
  const grid = useMemo(() => buildHeatGrid(habit, ctx, today, weekStart), [habit, ctx, today, weekStart])
  const month = useMemo(() => buildMonthGrid(habit, ctx, today, offset, weekStart), [habit, ctx, today, offset, weekStart])
  const letters = weekdayLetters(weekStart)

  return <div>
    <div className="mb-3 w-[190px] self-end" style={{ marginLeft: 'auto' }}><Segmented small label="History view" value={view} onChange={setView} options={[{ id: 'heat', label: 'Heatmap' }, { id: 'month', label: 'Month' }]} /></div>
    <div className={`${surface} p-4`}>
      {view === 'heat'
        ? <div role="group" aria-label="Daily history, last 12 weeks" className="grid grid-cols-[18px_repeat(12,1fr)] gap-1">
          <span />
          {grid.map((col) => <span key={col.weekStart} className="h-4 whitespace-nowrap text-[11px] leading-4 text-muted">{col.monthLabel ?? ''}</span>)}
          {letters.map((letter, row) => <div key={row} className="contents">
            <span className="grid place-items-center text-[11px] text-muted" aria-hidden="true">{letter}</span>
            {grid.map((col) => {
              const c = col.cells[row]
              return <button key={c.key} type="button" disabled={inactive(c)} aria-hidden={c.state === 'fut' || undefined} tabIndex={c.state === 'fut' ? -1 : undefined} aria-label={cellLabel(c)} onClick={() => onPick(c.key)}
                className={`aspect-square min-w-0 rounded-[6px] hs-${c.state} ${c.key === today ? 'hs-today' : ''}`} />
            })}
          </div>)}
        </div>
        : <div>
          <div className="mb-3 flex items-center justify-between">
            <button type="button" aria-label="Previous month" disabled={offset <= -MONTHS_BACK} onClick={() => setOffset((v) => v - 1)} className={chip}><Icon name="chevronLeft" size={20} /></button>
            <h3 className="serif text-[20px] leading-6">{month.title}</h3>
            <button type="button" aria-label="Next month" disabled={offset >= 0} onClick={() => setOffset((v) => v + 1)} className={chip}><Icon name="chevronRight" size={20} /></button>
          </div>
          <div className="grid grid-cols-7 gap-y-1 text-center text-[11px] text-muted" aria-hidden="true">{letters.map((l, i) => <span key={i}>{l}</span>)}</div>
          <div className="mt-1 grid grid-cols-7 justify-items-center gap-y-1">{month.cells.map((c, i) => c
            ? <button key={c.key} type="button" disabled={inactive(c)} aria-label={cellLabel(c)} onClick={() => onPick(c.key)}
              className={`size-11 rounded-[14px] text-[14px] hs-${c.state} ${c.state === 'off' ? 'opacity-50' : ''} ${c.key === today ? 'ring-[1.5px] ring-accent' : ''} ${inactive(c) ? 'opacity-30' : ''}`} style={{ visibility: c.state === 'fut' ? 'visible' : undefined }}>{Number(c.key.slice(8))}</button>
            : <span key={`b${i}`} />)}</div>
        </div>}
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[12px] text-muted">{LEGEND.map((l) => <li key={l.label} className="flex items-center gap-1.5"><i aria-hidden="true" className={`size-3 rounded-[3px] ${l.cls}`} />{l.label}</li>)}</ul>
    </div>
  </div>
}
