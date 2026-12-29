import { useInnerScreen } from '../../components/inner'
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Icon } from '../../icons'
import type { DateKey } from '../../domain/types'

export const fmtDate = (key: DateKey) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${key}T12:00:00`))
export const fmtDateLong = (key: DateKey) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${key}T12:00:00`))
export const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export const GOLD = 'linear-gradient(90deg, var(--gold-from), var(--gold-to))'

/** Back button, serif title and a small detail line. Same shape as the Habits subscreens. */
export function SubHeading({ title, detail, onBack, action }: { title: string; detail?: string; onBack: () => void; action?: ReactNode }) {
  // A pushed page moves focus to its title, so keyboard and screen reader users start where the new content starts.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  useInnerScreen()
  return (
    <header className="mb-5 pt-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <button type="button" onClick={onBack} aria-label="Back" className="on-photo -ml-3 grid size-12 shrink-0 place-items-center text-ink"><Icon name="chevronLeft" /></button>
        {action}
      </div>
      <h1 ref={heading} tabIndex={-1} className="on-photo serif mt-2 break-words text-[28px] leading-[34px] outline-none">{title}</h1>
      {detail && <p className="on-photo mt-1 text-[13px] text-muted">{detail}</p>}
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

/** Arrow keys, Home and End move a radio group's selection, with one tab stop (roving tabindex). */
export function radioKeys<T>(values: readonly T[], current: T, select: (v: T) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const i = values.indexOf(current)
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % values.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i + values.length - 1) % values.length : e.key === 'Home' ? 0 : e.key === 'End' ? values.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    select(values[next])
    ;(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')[next])?.focus()
  }
}
