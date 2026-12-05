import type { ReactNode } from 'react'
import { Icon } from '../../icons'
import type { DateKey } from '../../domain/types'

export const fmtDate = (key: DateKey) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${key}T12:00:00`))
export const fmtDateLong = (key: DateKey) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${key}T12:00:00`))
export const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export const GOLD = 'linear-gradient(90deg, var(--gold-from), var(--gold-to))'

/** Back button, serif title and a small detail line. Same shape as the Habits subscreens. */
export function SubHeading({ title, detail, onBack, action }: { title: string; detail?: string; onBack: () => void; action?: ReactNode }) {
  return (
    <header className="mb-5 flex items-center gap-2 pt-3">
      <button type="button" onClick={onBack} aria-label="Back" className="grid size-12 shrink-0 place-items-center rounded-full bg-tint"><Icon name="chevronLeft" /></button>
      <div className="min-w-0 flex-1"><h1 className="serif line-clamp-2 text-[27px] leading-8">{title}</h1>{detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}</div>
      {action}
    </header>
  )
}

/** The goal line split into one segment per challenge day. Static: only the segment colors change. */
export function SegmentLine({ count, length, complete = false, label }: { count: number; length: number; complete?: boolean; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={length} aria-valuenow={count} aria-valuetext={`${count} of ${length} days`} className="flex h-1.5 gap-px">
      {Array.from({ length }, (_, i) => (
        <span key={i} className="min-w-0 flex-1 rounded-full" style={{ background: i < count ? (complete ? GOLD : 'var(--accent)') : 'color-mix(in srgb, var(--ink) 14%, transparent)' }} />
      ))}
    </div>
  )
}
