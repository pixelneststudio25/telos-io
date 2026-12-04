import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../icons'
import { Sheet } from '../../components/Sheet'
import { dow, fromKey, toKey } from '../../domain/dates'
import { buildDay, completion, makeCtx } from '../../domain/today'
import type { Data, DateKey } from '../../domain/types'

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const shiftMonth = (ym: string, n: number) => { const d = fromKey(`${ym}-01`); d.setMonth(d.getMonth() + n); return toKey(d).slice(0, 7) }

/** Jump to any day. Each day is tinted by how much was finished; a fully finished day is gold, because it was earned. */
export function MonthSheet({ open, onClose, selected, today, data, onPick }: { open: boolean; onClose: () => void; selected: DateKey; today: DateKey; data: Data; onPick: (k: DateKey) => void }) {
  const [month, setMonth] = useState(selected.slice(0, 7))
  useEffect(() => { if (open) setMonth(selected.slice(0, 7)) }, [open, selected])
  const ws = data.settings.weekStart
  const ctx = useMemo(() => makeCtx(data), [data])

  const cells = useMemo(() => {
    const first = `${month}-01`
    const lead = (dow(first) - ws + 7) % 7
    const count = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
    return [
      ...Array.from({ length: lead }, () => null),
      ...Array.from({ length: count }, (_, i) => {
        const key = `${month}-${String(i + 1).padStart(2, '0')}`
        const ratio = key > today ? null : completion(data, key, today, ctx)
        const v = buildDay(data, key, today, ctx)
        return { key, n: i + 1, ratio, done: v.done, total: v.total }
      }),
    ]
  }, [month, ws, today, data, ctx])

  const title = fromKey(`${month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  return (
    <Sheet open={open} onClose={onClose} title="Pick a day" size="auto"
      footer={<button onClick={() => { onPick(today); onClose() }} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink active:scale-[0.98]">Back to today</button>}>
      <div className="flex items-center justify-between pb-2">
        <button onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month" className="-ml-3 grid size-12 place-items-center text-muted"><Icon name="chevronLeft" /></button>
        <p className="serif text-[22px]" aria-live="polite">{title}</p>
        <button onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month" className="-mr-3 grid size-12 place-items-center text-muted"><Icon name="chevronRight" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 pb-1 text-center text-xs text-muted" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{LETTERS[(i + ws) % 7]}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1 pb-4">
        {cells.map((c, i) => c === null ? <span key={`e${i}`} /> : (
          <button key={c.key} onClick={() => { onPick(c.key); onClose() }}
            aria-label={`${fromKey(c.key).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${c.total && c.key <= today ? `, ${c.done} of ${c.total} done` : ''}`}
            aria-current={c.key === today ? 'date' : undefined}
            className={`relative grid aspect-square place-items-center rounded-full text-[15px] ${c.key === today ? 'font-bold' : ''} ${c.key > today ? 'text-muted' : ''}`}
            style={{
              background: c.ratio === null ? 'transparent' : c.ratio >= 1 ? 'linear-gradient(135deg, var(--gold-from), var(--gold-to))' : c.ratio > 0 ? `color-mix(in srgb, var(--accent) ${14 + c.ratio * 46}%, transparent)` : 'var(--tint)',
              color: c.ratio !== null && c.ratio >= 1 ? 'var(--on-gold)' : undefined,
              outline: c.key === selected ? '2px solid var(--ink)' : undefined, outlineOffset: 1,
            }}>
            {c.n}
            {c.key === today && <span aria-hidden="true" className="absolute bottom-1 size-1 rounded-full bg-current" />}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
