import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../../icons'
import { Sheet } from '../../components/Sheet'
import type { Habit } from '../../domain/types'

export const surface = 'rounded-card bg-surface shadow-[0_2px_16px_rgb(15_27_51/0.045)]'
export const chip = 'grid size-11 shrink-0 place-items-center rounded-full bg-tint text-ink transition-opacity disabled:opacity-35'

const SIZES = { row: { box: 44, icon: 22, radius: 14 }, card: { box: 52, icon: 22, radius: 14 }, detail: { box: 64, icon: 30, radius: 20 } } as const

/** The per-habit coloured tile. Hue is the habit's own; lightness follows the theme token. */
export function HabitTile({ habit, size }: { habit: Pick<Habit, 'hue' | 'icon'>; size: keyof typeof SIZES }) {
  const s = SIZES[size]
  return <span aria-hidden="true" className="grid shrink-0 place-items-center" style={{ width: s.box, height: s.box, borderRadius: s.radius, background: `hsl(${habit.hue} 45% 50% / .2)`, color: `hsl(${habit.hue} 55% var(--lightness))` }}>
    <Icon name={habit.icon as IconName} size={s.icon} />
  </span>
}

/** Confirmation in a small sheet. The destructive choice is the right-hand button. */
export function ConfirmSheet({ open, title, body, cancel, confirm, danger, onCancel, onConfirm }: { open: boolean; title: string; body: string; cancel: string; confirm: string; danger?: boolean; onCancel: () => void; onConfirm: () => void }) {
  return <Sheet open={open} onClose={onCancel} title={title} size="auto" footer={<div className="flex gap-2">
    <button type="button" onClick={onCancel} className="h-12 flex-1 rounded-control bg-tint font-semibold">{cancel}</button>
    <button type="button" onClick={onConfirm} className={`h-12 flex-1 rounded-control font-semibold ${danger ? 'bg-danger text-on-ink' : 'bg-ink text-on-ink'}`}>{confirm}</button>
  </div>}>
    <p className="px-5 py-4 text-sm leading-6 text-muted">{body}</p>
  </Sheet>
}

export interface MenuItem { label: string; onSelect: () => void; danger?: boolean }

/** Small popover menu. Anchored inside a relative wrapper so it is never clipped. Closes on outside tap, Escape and selection, and returns focus to its trigger. */
export function MenuButton({ label, icon = 'more', items, size = 44, align = 'right' }: { label: string; icon?: 'more'; items: MenuItem[]; size?: 40 | 44; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const close = (restore = true) => { setOpen(false); if (restore) trigger.current?.focus() }
  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) close(false) }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const els = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
        const i = els.indexOf(document.activeElement as HTMLElement)
        e.preventDefault(); els[(i + (e.key === 'ArrowDown' ? 1 : els.length - 1)) % els.length]?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey, true) }
  }, [open])
  return <div ref={wrap} className="relative">
    <button ref={trigger} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
      className="grid place-items-center rounded-full bg-tint" style={{ width: size, height: size }}><Icon name={icon} size={20} /></button>
    {open && <div ref={menu} role="menu" aria-label={label} className={`absolute top-full z-30 mt-2 min-w-[190px] rounded-[16px] bg-surface p-1 shadow-[var(--shadow-float)] ${align === 'right' ? 'right-0' : 'left-0'}`}>
      {items.map((it) => <button key={it.label} role="menuitem" type="button" onClick={() => { close(); it.onSelect() }}
        className={`flex h-11 w-full items-center rounded-[12px] px-3 text-left text-[15px] font-medium hover:bg-tint ${it.danger ? 'text-danger' : ''}`}>{it.label}</button>)}
    </div>}
  </div>
}

export function Segmented<T extends string>({ value, options, onChange, label, small }: { value: T | null; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string; small?: boolean }) {
  return <div role="radiogroup" aria-label={label} className={`grid gap-1 rounded-[14px] bg-tint p-1`} style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
    {options.map((o) => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
      className={`rounded-[10px] font-medium ${small ? 'h-8 text-[13px]' : 'h-11 text-[15px]'} ${value === o.id ? 'bg-surface text-ink shadow-[0_2px_8px_-3px_rgb(15_27_51/0.3)]' : 'text-muted'}`}>{o.label}</button>)}
  </div>
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="mt-7"><div className="mb-3 flex items-center justify-between gap-3"><h2 className="serif text-[20px] leading-6">{title}</h2>{aside}</div>{children}</section>
}

// ---- Small shared helpers (moved here from the old single-file screen) ----
import type { DateKey, Season } from '../../domain/types'
import { toKey } from '../../domain/dates'

export const TODAY = () => toKey(new Date())
export const fmtDate = (key: DateKey) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${key}T12:00:00`))
export const rangeLabel = (season: Season) => `${fmtDate(season.startsAt)} – ${fmtDate(season.endsAt)}`
export const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `t-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export function SubscreenHeading({ title, detail, onBack, action }: { title: string; detail?: string; onBack: () => void; action?: ReactNode }) {
  return <header className="mb-5 flex items-center gap-2 pt-3">
    <button type="button" onClick={onBack} aria-label="Back" className="grid size-12 shrink-0 place-items-center rounded-full bg-tint"><Icon name="chevronLeft" /></button>
    <div className="min-w-0 flex-1"><h1 className="serif line-clamp-2 text-[27px] leading-8">{title}</h1>{detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}</div>
    {action}
  </header>
}
