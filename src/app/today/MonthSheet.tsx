import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../icons'
import { Button } from '../../components/Button'
import { Sheet } from '../../components/Sheet'
import { addDays, dow, fromKey, toKey } from '../../domain/dates'
import { buildDay, completion, makeCtx, MAX_DAYS_BACK } from '../../domain/today'
import type { Data, DateKey } from '../../domain/types'

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const shiftMonth = (ym: string, n: number) => { const d = fromKey(`${ym}-01`); d.setMonth(d.getMonth() + n); return toKey(d).slice(0, 7) }

/** Jump to any day. Each day is tinted by how much was finished; a fully finished day is gold, because it was earned. */
export function MonthSheet({ open, onClose, selected, today, data, onPick }: { open: boolean; onClose: () => void; selected: DateKey; today: DateKey; data: Data; onPick: (k: DateKey) => void }) {
  const [month, setMonth] = useState(selected.slice(0, 7))
  useEffect(() => { if (open) setMonth(selected.slice(0, 7)) }, [open, selected])
  const ws = data.settings.weekStart
  const ctx = useMemo(() => makeCtx(data), [data])

  const earliest = addDays(today, -MAX_DAYS_BACK)

  const cells = useMemo(() => {
    const first = `${month}-01`
    const lead = (dow(first) - ws + 7) % 7
    const count = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
    return [
      ...Array.from({ length: lead }, () => null),
      ...Array.from({ length: count }, (_, i) => {
        const key = `${month}-${String(i + 1).padStart(2, '0')}`
        const outOfRange = key > today || key < earliest
        const ratio = key > today ? null : completion(data, key, today, ctx)
        const v = buildDay(data, key, today, ctx)
        return { key, n: i + 1, ratio, done: v.done, total: v.total, disabled: outOfRange }
      }),
    ]
  }, [month, ws, today, data, ctx, earliest])

  const prevMonthDisabled = addDays(`${month}-01`, -1) < earliest
  const nextMonthDisabled = month >= today.slice(0, 7)
  const title = fromKey(`${month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  return (
    <Sheet open={open} onClose={onClose} title="Pick a day" size="auto"
      footer={month !== today.slice(0, 7) || selected !== today ? <Button className="w-full" onClick={() => { onPick(today); onClose() }}>Back to today</Button> : undefined}>
      <div className="flex items-center justify-between pb-2">
        <button onClick={() => setMonth((m) => shiftMonth(m, -1))} disabled={prevMonthDisabled} aria-label="Previous month"
          className="grid size-12 place-items-center rounded-full bg-tint text-muted disabled:opacity-35"><Icon name="chevronLeft" /></button>
        <p className="serif text-[22px]" aria-live="polite">{title}</p>
        <button onClick={() => setMonth((m) => shiftMonth(m, 1))} disabled={nextMonthDisabled} aria-label="Next month"
          className="grid size-12 place-items-center rounded-full bg-tint text-muted disabled:opacity-35"><Icon name="chevronRight" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 pb-1 text-center text-xs text-muted" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{LETTERS[(i + ws) % 7]}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1 pb-4">
        {cells.map((c, i) => c === null ? <span key={`e${i}`} /> : (
          <button key={c.key} onClick={() => { onPick(c.key); onClose() }} disabled={c.disabled}
            aria-label={`${fromKey(c.key).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${c.total && c.key <= today ? `, ${c.done} of ${c.total} done` : ''}${c.disabled ? ', not available' : ''}`}
            aria-current={c.key === today ? 'date' : undefined}
            className={`relative grid aspect-square place-items-center rounded-full text-[15px] disabled:pointer-events-none ${c.key === today ? 'font-bold' : ''} ${c.disabled ? 'text-muted opacity-35' : ''}`}
            style={{
              background: c.disabled || c.ratio === null ? 'transparent' : c.ratio >= 1 ? 'linear-gradient(135deg, var(--gold-from), var(--gold-to))' : c.ratio > 0 ? `color-mix(in srgb, var(--accent) ${14 + c.ratio * 46}%, transparent)` : 'var(--tint)',
              color: !c.disabled && c.ratio !== null && c.ratio >= 1 ? 'var(--on-gold)' : undefined,
              outline: c.key === today ? '1.5px solid var(--accent)' : c.key === selected ? '2px solid var(--ink)' : undefined,
              outlineOffset: c.key === today ? -1.5 : 1,
            }}>
            {c.n}
            {!c.disabled && c.ratio !== null && c.ratio > 0 && <span aria-hidden="true" className="absolute bottom-1 size-1.5 rounded-full" style={{ background: c.ratio >= 1 ? 'var(--on-gold)' : 'var(--progress)' }} />}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
