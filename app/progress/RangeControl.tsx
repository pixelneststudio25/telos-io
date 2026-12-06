import { m } from 'motion/react'
import { useRef, type KeyboardEvent } from 'react'
import type { RangeKey } from '../../domain/progress'
import { RANGES } from './copy'

/** Recessed track with a sliding thumb. Arrow keys, Home and End move between ranges. */
export function RangeControl({ value, onChange }: { value: RangeKey; onChange: (r: RangeKey) => void }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = RANGES.findIndex((r) => r.key === value)
    const next = e.key === 'ArrowRight' ? (i + 1) % RANGES.length : e.key === 'ArrowLeft' ? (i + RANGES.length - 1) % RANGES.length : e.key === 'Home' ? 0 : e.key === 'End' ? RANGES.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    const key = RANGES[next].key
    onChange(key)
    refs.current[key]?.focus()
  }
  return (
    <div role="tablist" aria-label="Progress range" className="mt-5 grid grid-cols-4 rounded-full bg-tint p-1">
      {RANGES.map((r) => (
        <button key={r.key} ref={(n) => { refs.current[r.key] = n }} id={`range-${r.key}`} type="button" role="tab" aria-selected={value === r.key} tabIndex={value === r.key ? 0 : -1}
          onKeyDown={move} onClick={() => onChange(r.key)} className="relative min-h-12 rounded-full text-sm font-semibold">
          {value === r.key && <m.span layoutId="progress-range" className="absolute inset-0 rounded-full bg-surface shadow-[0_1px_6px_rgb(15_27_51/0.1)]" transition={{ type: 'spring', stiffness: 450, damping: 35 }} />}
          <span className={`relative z-10 ${value === r.key ? 'text-ink' : 'text-muted'}`}>{r.label}</span>
        </button>
      ))}
    </div>
  )
}
