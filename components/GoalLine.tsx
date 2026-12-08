import { m, useReducedMotion } from 'motion/react'
import { ease } from '../motion/tokens'

/**
 * The signature. A thin line that fills left to right in the accent color and turns gold, with one sweep, at 100%.
 * Only transform and opacity animate.
 */
export function GoalLine({ value, complete = false, thick = false, sweep = true, fill, track, label = 'Progress', className = '' }: {
  value: number; complete?: boolean; thick?: boolean; sweep?: boolean; fill?: string; track?: string; label?: string; className?: string
}) {
  const reduced = useReducedMotion()
  const v = Math.max(0, Math.min(1, value))
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}
      className={`relative overflow-hidden rounded-full ${thick ? 'h-1' : 'h-[3px]'} ${className}`}
      style={{ background: track ?? 'color-mix(in srgb, var(--ink) 9%, transparent)' }}>
      <m.div className="absolute inset-0 origin-left rounded-full" initial={false} animate={{ scaleX: Math.max(v, 0.001) }}
        transition={{ duration: reduced ? 0.15 : 0.5, ease: ease.out }}
        style={{ background: complete ? 'linear-gradient(90deg, var(--gold-from), var(--gold-to))' : fill ?? 'var(--accent)' }} />
      {complete && sweep && !reduced && (
        <m.div key="sweep" aria-hidden="true" className="absolute inset-y-0 left-0 w-1/3"
          style={{ background: 'linear-gradient(90deg, transparent, rgb(255 255 255 / 0.8), transparent)' }}
          initial={{ x: '-110%' }} animate={{ x: '340%' }} transition={{ duration: 0.7, ease: ease.out }} />
      )}
    </div>
  )
}
