import { useState } from 'react'
import { Icon } from '../icons'
import { Sheet } from './Sheet'

/** Telos's own dropdown. Never use a native <select>: the phone draws it in its own style. */
export function Picker({ label, value, options, onChange, disabled }: { label: string; value: number; options: readonly number[]; onChange: (v: number) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} aria-haspopup="dialog" className="flex min-h-14 w-full items-center justify-between gap-3 rounded-card bg-surface px-4 text-left font-medium shadow-[0_1px_0_var(--line)]">
        <span>{label}</span>
        <span className="flex items-center gap-2 text-muted">{value}<Icon name="chevronDown" size={17} /></span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label} size="auto">
        <div role="radiogroup" aria-label={label} className="grid grid-cols-4 gap-2 pb-4">
          {options.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={n === value} onClick={() => { setOpen(false); if (n !== value) onChange(n) }}
              className={`h-14 rounded-card text-lg font-semibold ${n === value ? 'text-[var(--on-gold)]' : 'bg-tint'}`}
              style={n === value ? { background: 'linear-gradient(90deg, var(--gold-from), var(--gold-to))' } : undefined}>{n}</button>
          ))}
        </div>
      </Sheet>
    </>
  )
}
