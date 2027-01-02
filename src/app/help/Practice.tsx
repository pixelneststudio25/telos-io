import { useRef, useState } from 'react'
import { haptic } from '../../lib/haptics'

/** A pretend habit for trying the gestures. Nothing is saved. */
export function Practice() {
  const [done, setDone] = useState(false)
  const [dx, setDx] = useState(0)
  const [note, setNote] = useState('Swipe right to finish, left to snooze, or press and hold.')
  const start = useRef<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const say = (s: string) => { haptic(true); setNote(s) }
  const toggle = () => { setDone(!done); say(done ? 'Unticked.' : 'Done. That’s how a win feels.') }
  const end = (cancel: boolean) => {
    clearTimeout(timer.current)
    if (!cancel && start.current !== null) { if (dx > 70) toggle(); else if (dx < -70) say('Snoozed for 3 hours.') }
    start.current = null; setDx(0)
  }
  return (
    <div className="mt-3">
      <div className="flex touch-pan-y select-none items-center gap-3 rounded-[14px] bg-tint p-4" style={{ transform: `translateX(${dx}px)` }}
        onPointerDown={(e) => {
          if ((e.target as Element).closest('button')) return
          start.current = e.clientX
          e.currentTarget.setPointerCapture?.(e.pointerId)
          timer.current = setTimeout(() => { start.current = null; say('Menu: Skip, Shield and Edit.') }, 550)
        }}
        onPointerMove={(e) => {
          if (start.current === null) return
          const d = e.clientX - start.current
          if (Math.abs(d) > 8) clearTimeout(timer.current)
          setDx(Math.max(-100, Math.min(100, d)))
        }}
        onPointerUp={() => end(false)} onPointerCancel={() => end(true)} onContextMenu={(e) => e.preventDefault()}>
        <button type="button" aria-label="Tick practice habit" aria-pressed={done} onClick={toggle} className={`size-7 shrink-0 rounded-full border-2 border-accent ${done ? 'bg-accent' : ''}`} />
        <span className={done ? 'text-muted line-through' : ''}>Practice habit</span>
      </div>
      <p className="mt-2 text-sm text-muted" role="status">{note}</p>
    </div>
  )
}
