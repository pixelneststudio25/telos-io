import { useRef, useState, type ReactNode } from 'react'

const GO = 80

/** Drag right to finish, left to move to the next day. Both also have ordinary controls: tap the circle, or open the task. */
export function SwipeRow({ onDone, onLater, children }: { onDone?: () => void; onLater: () => void; children: ReactNode }) {
  const from = useRef<{ x: number; y: number } | null>(null)
  const moved = useRef(false)
  const [dx, setDx] = useState(0)
  const end = () => {
    if (dx > GO) onDone?.()
    else if (dx < -GO) onLater()
    from.current = null
    setDx(0)
  }
  return (
    <li data-vaul-no-drag className="relative touch-pan-y overflow-hidden rounded-2xl"
      onTouchStart={(e) => { from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; moved.current = false }}
      onTouchMove={(e) => {
        if (!from.current) return
        const x = e.touches[0].clientX - from.current.x
        if (!moved.current && Math.abs(x) < Math.abs(e.touches[0].clientY - from.current.y) + 8) return
        moved.current = true
        e.stopPropagation()
        setDx(Math.max(-120, Math.min(onDone ? 120 : 0, x)))
      }}
      onTouchEnd={end} onTouchCancel={() => { from.current = null; setDx(0) }}
      onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false } }}>
      {dx !== 0 && <span aria-hidden="true" className={`absolute inset-0 flex items-center rounded-2xl px-4 text-sm font-semibold ${dx > 0 ? 'justify-start bg-[var(--accent)] text-white' : 'justify-end bg-[color-mix(in_srgb,var(--gold)_35%,transparent)]'}`}>{dx > 0 ? 'Done' : 'Next day'}</span>}
      <div className={`relative flex min-h-12 items-center gap-1 ${dx ? 'bg-surface' : 'transition-transform'}`} style={dx ? { transform: `translateX(${dx}px)` } : undefined}>{children}</div>
    </li>
  )
}
