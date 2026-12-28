import type { CSSProperties } from 'react'

/** A gold arc turning around a faint ring. With reduced motion it holds still and breathes instead. */
export function Spinner({ size = 56, label }: { size?: number; label?: string }) {
  return (
    <span className="inline-flex flex-col items-center gap-3">
      <span aria-hidden="true" data-testid="spinner" className="spinner relative block shrink-0" style={{ width: size, height: size, '--w': `${Math.max(2, Math.round(size / 14))}px` } as CSSProperties}>
        <i /><i />
      </span>
      {label && <span className="text-sm text-muted">{label}</span>}
    </span>
  )
}
