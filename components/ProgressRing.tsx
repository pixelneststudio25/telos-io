import { m } from 'motion/react'
import { ease } from '../motion/tokens'

const SIZE = 64
const STROKE = 5
const R = 26
const C = 2 * Math.PI * R // ≈ 163.4

/**
 * The ring-style progress indicator used on the Today hero card only (section 5.4 of the spec).
 * Every other screen keeps the horizontal GoalLine — this is a deliberate, scoped exception.
 */
export function ProgressRing({ value, complete = false, label }: { value: number; complete?: boolean; label: string }) {
  const clamped = Math.max(0, Math.min(1, value))
  const offset = C * (1 - clamped)
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamped * 100)}
      style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--tint)" strokeWidth={STROKE} />
      <m.circle
        cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none"
        stroke={complete ? 'var(--gold)' : 'var(--accent)'}
        strokeWidth={STROKE} strokeLinecap="round"
        strokeDasharray={C}
        initial={false}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.5, ease: ease.out }}
      />
    </svg>
  )
}
