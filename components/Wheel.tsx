import { useEffect, useRef, useState } from 'react'
import { Icon } from '../icons'
import { Sheet } from './Sheet'
import { fromKey, toKey } from '../domain/dates'
import type { DateKey } from '../domain/types'

const ROW = 48

/** One scroll-snap wheel column. The centred row is the value. Shared by every picker in Telos. */
export function WheelColumn<T extends string | number>({ label, values, value, onChange, format = String }: {
  label: string; values: T[]; value: T; onChange: (v: T) => void; format?: (v: T) => string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<T | null>(null)
  useEffect(() => {
    const index = values.indexOf(value)
    if (ref.current && index >= 0 && last.current !== value) {
      const top = index * ROW
      if (typeof ref.current.scrollTo === 'function') ref.current.scrollTo({ top, behavior: last.current === null ? 'auto' : 'smooth' })
      else ref.current.scrollTop = top
    }
    last.current = value
  }, [value, values])
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-2 text-center text-xs font-medium text-muted">{label}</p>
      <div className="relative">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-12 h-12 rounded-control bg-tint" />
        <div ref={ref} role="listbox" aria-label={label} onScroll={(event) => {
          const index = Math.max(0, Math.min(values.length - 1, Math.round(event.currentTarget.scrollTop / ROW)))
          if (values[index] !== value) onChange(values[index])
        }} className="relative h-36 snap-y snap-mandatory overflow-y-auto py-12 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {values.map((v) => (
            <button type="button" role="option" aria-selected={v === value} key={String(v)} onClick={() => onChange(v)}
              className={`flex h-12 w-full snap-center items-center justify-center text-[17px] tabular-nums ${v === value ? 'font-semibold text-ink' : 'text-muted'}`}>{format(v)}</button>
          ))}
        </div>
      </div>
    </div>
  )
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate()
const SHORT = (k: DateKey) => { const d = fromKey(k); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}` }

/** Field that looks like an input and opens a wheel sheet. Replaces the native date input everywhere. */
export function DateField({ id, label, value, onChange, min }: { id: string; label: string; value: DateKey; onChange: (v: DateKey) => void; min?: DateKey }) {
  const [open, setOpen] = useState(false)
  const start = fromKey(value)
  const [y, setY] = useState(start.getFullYear())
  const [m, setM] = useState(start.getMonth() + 1)
  const [d, setD] = useState(start.getDate())
  const openSheet = () => { const p = fromKey(value); setY(p.getFullYear()); setM(p.getMonth() + 1); setD(p.getDate()); setOpen(true) }
  const year = new Date().getFullYear()
  const years = Array.from({ length: 12 }, (_, i) => year - 1 + i)
  if (!years.includes(y)) years.push(y)
  years.sort((a, b) => a - b)
  const days = Array.from({ length: daysIn(y, m) }, (_, i) => i + 1)
  const day = Math.min(d, days.length)
  const done = () => {
    const picked = toKey(new Date(y, m - 1, day, 12))
    onChange(min && picked < min ? min : picked)
    setOpen(false)
  }
  return <>
    <button id={id} type="button" aria-haspopup="dialog" onClick={openSheet} className="flex h-12 w-full min-w-0 items-center justify-between gap-2 rounded-control bg-surface px-3 text-left text-sm font-medium">
      <span className="truncate">{SHORT(value)}</span><Icon name="chevronDown" size={16} />
    </button>
    <Sheet open={open} onClose={() => setOpen(false)} title={label} size="auto" footer={<button type="button" onClick={done} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Done</button>}>
      <div className="flex gap-2 px-5 pb-3 pt-2">
        <WheelColumn label="Day" values={days} value={day} onChange={setD} />
        <WheelColumn label="Month" values={MONTHS.map((_, i) => i + 1)} value={m} onChange={setM} format={(v) => MONTHS[v - 1]} />
        <WheelColumn label="Year" values={years} value={y} onChange={setY} />
      </div>
    </Sheet>
  </>
}

/** Choose one of a few options with a wheel sheet. The only way to build a "select" in Telos. */
export function SelectField<T extends string | number>({ id, label, value, options, onChange, format = String }: {
  id: string; label: string; value: T; options: T[]; onChange: (v: T) => void; format?: (v: T) => string
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  return <>
    <button id={id} type="button" aria-haspopup="dialog" onClick={() => { setDraft(value); setOpen(true) }} className="flex h-12 w-full min-w-0 items-center justify-between gap-2 rounded-control bg-surface px-3 text-left text-sm font-medium">
      <span className="truncate">{format(value)}</span><Icon name="chevronDown" size={16} />
    </button>
    <Sheet open={open} onClose={() => setOpen(false)} title={label} size="auto" footer={<button type="button" onClick={() => { onChange(draft); setOpen(false) }} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Done</button>}>
      <div className="px-5 pb-3 pt-2"><WheelColumn label={label} values={options} value={draft} onChange={setDraft} format={format} /></div>
    </Sheet>
  </>
}

/** Custom checkbox: a real hidden input (keeps accessibility and tests) with a drawn box. */
export function Checkbox({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: () => void; label?: string }) {
  return (
    <span className="relative grid size-6 shrink-0 place-items-center">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} aria-label={label} className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed" />
      <span aria-hidden="true" className="pointer-events-none grid size-6 place-items-center rounded-[8px] border-[1.5px] border-[var(--muted)]/50 bg-transparent text-on-ink transition-colors peer-checked:border-ink peer-checked:bg-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)] [&>svg]:scale-50 [&>svg]:opacity-0 peer-checked:[&>svg]:scale-100 peer-checked:[&>svg]:opacity-100 [&>svg]:transition">
        <Icon name="check" size={14} />
      </span>
    </span>
  )
}
