import { m, useReducedMotion } from 'motion/react'
import { spring } from '../motion/tokens'

/** Press compresses, release draws the check, the fill grows from the center, one soft pulse. */
export function CheckCircle({ checked, onToggle, label, disabled = false, size = 32, tone = 'accent' }: { checked: boolean; onToggle?: () => void; label: string; disabled?: boolean; size?: number; tone?: 'accent' | 'ink' }) {
  const reduced = useReducedMotion()
  return (
    <m.button type="button" role="checkbox" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onToggle}
      whileTap={disabled ? undefined : { scale: 0.9 }} transition={spring.snappy}
      className="cc -mr-2 grid size-12 shrink-0 place-items-center disabled:opacity-60">
      <m.span initial={false} animate={checked && !reduced ? { scale: [1, 1.12, 1] } : { scale: 1 }} transition={{ duration: 0.28, times: [0, 0.5, 1] }}
        className="relative grid place-items-center rounded-full" style={{ width: size, height: size }}>
        <span className="absolute inset-0 rounded-full border-2 transition-colors duration-150"
          style={{ borderColor: checked ? `var(--${tone === 'ink' ? 'ink' : 'accent'})` : tone === 'ink' ? 'var(--muted)' : 'color-mix(in srgb, var(--ink) 24%, transparent)' }} />
        <m.span className={`absolute inset-0 rounded-full ${tone === 'ink' ? 'bg-ink' : 'bg-accent'}`} initial={false} animate={{ scale: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={reduced ? { duration: 0.15 } : spring.snappy} />
        <svg viewBox="0 0 24 24" className="relative size-[18px]" fill="none" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <m.path d="M5 12.5l4.5 4.5L19 7" stroke="var(--on-ink)" initial={false} animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
            transition={{ duration: reduced ? 0.15 : 0.22, delay: checked && !reduced ? 0.06 : 0 }} />
        </svg>
      </m.span>
    </m.button>
  )
}
