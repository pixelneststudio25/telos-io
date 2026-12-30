import { BusyLabel } from './Busy'
import { m } from 'motion/react'
import { useId, type KeyboardEvent, type ReactNode } from 'react'
import { Icon, type IconName } from '../icons'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { radioKeys } from '../app/challenges/shared'

/** An inset group: small label above, rounded card, hairline dividers, optional footnote below. */
export function SettingsGroup({ title, footer, children }: { title?: string; footer?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className="mt-7">
      {title && <h2 id={id} className="mb-2 px-1 text-[13px] font-semibold text-muted">{title}</h2>}
      <div className="divide-y divide-[var(--line)] overflow-hidden rounded-card bg-surface shadow-[0_1px_0_var(--line)]">{children}</div>
      {footer && <p className="mt-2 px-1 text-xs leading-5 text-muted">{footer}</p>}
    </section>
  )
}

/** A tappable row (label, live value, chevron) or, with no onClick, a plain read-only row. */
export function SettingsRow({ label, value, onClick, danger = false, trailing, tourId, icon, hint }: { label: string; value?: string; onClick?: () => void; danger?: boolean; trailing?: ReactNode; tourId?: string; icon?: IconName; hint?: string }) {
  const id = useId()
  const body = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-3">
        {icon && <span className={`grid size-9 shrink-0 place-items-center rounded-[12px] bg-tint ${danger ? 'text-danger' : 'text-accent-text'}`}><Icon name={icon} size={19} /></span>}
        <span className="min-w-0">
          <span id={`${id}l`} className={`block text-[16px] font-medium ${danger ? 'text-danger' : ''}`}>{label}</span>
          {hint && <span id={`${id}h`} className="block text-[13px] leading-[18px] text-muted">{hint}</span>}
        </span>
      </span>
      <span className="flex max-w-[38%] shrink-0 items-center gap-2 text-sm text-muted">
        {value && <span id={`${id}v`} className="truncate">{value}</span>}
        {trailing}
        {onClick && <Icon name="chevronRight" size={17} />}
      </span>
    </>
  )
  const cls = 'flex min-h-16 w-full items-center justify-between gap-3 px-4 py-2.5 text-left'
  return onClick
    ? <button type="button" data-tour={tourId} onClick={onClick} aria-labelledby={value ? `${id}l ${id}v` : `${id}l`} aria-describedby={hint ? `${id}h` : undefined} className={`${cls} active:bg-tint`}>{body}</button>
    : <div className={cls}>{body}</div>
}

/** Recessed track with a sliding thumb, for choices of two to four. Arrow keys, Home and End move the selection. */
export function SegmentedControl<T extends string | number>({ label, value, options, onChange, name }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void; name: string
}) {
  const values = options.map((o) => o.value)
  return (
    <div role="radiogroup" aria-label={label} className="grid rounded-full bg-tint p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
            onKeyDown={radioKeys(values, value, onChange) as (e: KeyboardEvent<HTMLButtonElement>) => void} onClick={() => onChange(o.value)}
            className="relative min-h-12 rounded-full text-sm font-semibold">
            {on && <m.span layoutId={`seg-${name}`} className="absolute inset-0 rounded-full bg-surface shadow-[0_1px_6px_rgb(15_27_51/0.1)]" transition={{ type: 'spring', stiffness: 450, damping: 35 }} />}
            <span className={`relative z-10 ${on ? 'text-ink' : 'text-muted'}`}>{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** A selectable card with an optional preview. Use inside a role="radiogroup" with radioKeys. */
export function ChoiceCard({ selected, onSelect, title, body, children }: { selected: boolean; onSelect: () => void; title: string; body?: string; children?: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={selected} tabIndex={selected ? 0 : -1} onClick={onSelect}
      className={`w-full rounded-card bg-surface p-4 text-left ring-2 transition-shadow ${selected ? 'ring-[var(--accent)]' : 'ring-transparent'}`}>
      {children && <div className="mb-3" aria-hidden="true">{children}</div>}
      <span className="flex items-center justify-between gap-3">
        <span className="font-semibold">{title}</span>
        {selected && <Icon name="check" size={18} />}
      </span>
      {body && <span className="mt-1 block text-sm leading-5 text-muted">{body}</span>}
    </button>
  )
}

/** In-sheet confirmation. Replaces native confirm(). Extra content (such as a typed word) goes in children. */
export function ConfirmSheet({ open, onClose, title, body, confirmLabel, onConfirm, danger = false, confirmDisabled = false, busy = false, raised, children }: {
  open: boolean; onClose: () => void; title: string; body: string; confirmLabel: string; onConfirm: () => void
  danger?: boolean; confirmDisabled?: boolean; busy?: boolean; raised?: boolean; children?: ReactNode
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} size="auto" raised={raised} footer={
      <div className="grid gap-2">
        <Button variant={danger ? 'danger' : 'primary'} className="w-full" disabled={confirmDisabled || busy} aria-busy={busy} onClick={onConfirm}><BusyLabel busy={busy} working="Working…">{confirmLabel}</BusyLabel></Button>
        <Button variant="quiet" className="w-full" onClick={onClose}>Cancel</Button>
      </div>
    }>
      <div className="pb-3">
        <p className="text-[15px] leading-6 text-muted">{body}</p>
        {children}
      </div>
    </Sheet>
  )
}
