import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'

/** Drag past this many px to commit a swipe. */
export const SWIPE_COMMIT = 90
const ACTIVATE = 12      // horizontal px before a drag starts
const VERTICAL_CANCEL = 10 // vertical px (and more than horizontal) that hands the gesture back to the page
const HOLD_MS = 500
const HOLD_SLOP = 8
const EASE = 'cubic-bezier(.2,.8,.2,1)'

/**
 * Row gestures: drag right to complete, drag left to snooze (today only), hold to open the action menu.
 * Pointer Events with `touch-action: pan-y`, so vertical scrolling is never blocked. The row follows the
 * finger at 0.6x and tints blue (complete) or gold (snooze). Releasing past 90px commits; otherwise it springs back.
 * Anything marked `data-no-swipe` (the count stepper, checklist items) never starts a gesture.
 */
export function GestureRow({ enabled, canComplete, canSnooze, onComplete, onSnooze, onMenu, className = '', style, children }: {
  /** Menu and gestures at all (false on locked days). */
  enabled: boolean
  /** Swipe right completes (open rows only). */
  canComplete: boolean
  /** Swipe left snoozes (open rows, today only). */
  canSnooze: boolean
  onComplete: () => void
  onSnooze: () => void
  onMenu: () => void
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  const el = useRef<HTMLDivElement>(null)
  const st = useRef({ id: -1, x: 0, y: 0, dx: 0, active: false, held: false, moved: false })
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined)
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef({ onComplete, onSnooze, onMenu, canComplete, canSnooze })
  latest.current = { onComplete, onSnooze, onMenu, canComplete, canSnooze }
  useEffect(() => () => { clearTimeout(hold.current); clearTimeout(settle.current) }, [])

  const swipeable = enabled && (canComplete || canSnooze)

  const reset = (animate: boolean) => {
    const node = el.current
    if (!node) return
    clearTimeout(settle.current)
    if (animate) {
      node.style.transition = `transform 300ms ${EASE}, background-color 300ms ${EASE}`
      settle.current = setTimeout(() => { node.style.transition = '' }, 320)
    }
    node.style.transform = ''
    node.style.backgroundColor = ''
  }
  const release = () => {
    clearTimeout(hold.current)
    const s = st.current
    s.id = -1
    if (s.held) setTimeout(() => { st.current.moved = false }, 60)
    if (s.active) {
      const dx = s.dx
      s.active = false
      s.moved = true
      setTimeout(() => { st.current.moved = false }, 60) // swallow the click that follows a drag
      reset(true)
      if (dx > SWIPE_COMMIT && latest.current.canComplete) latest.current.onComplete()
      else if (dx < -SWIPE_COMMIT && latest.current.canSnooze) latest.current.onSnooze()
    }
  }

  const down = (e: React.PointerEvent) => {
    if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return
    if ((e.target as HTMLElement).closest('[data-no-swipe]')) return
    const s = st.current
    s.id = e.pointerId; s.x = e.clientX; s.y = e.clientY; s.dx = 0; s.active = false; s.held = false; s.moved = false
    clearTimeout(hold.current)
    hold.current = setTimeout(() => {
      if (st.current.id !== e.pointerId || st.current.active) return
      st.current.held = true; st.current.moved = true; st.current.id = -1
      latest.current.onMenu()
    }, HOLD_MS)
  }
  const move = (e: React.PointerEvent) => {
    const s = st.current
    if (e.pointerId !== s.id) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (!s.active) {
      if (Math.abs(dy) > VERTICAL_CANCEL && Math.abs(dy) > Math.abs(dx)) { clearTimeout(hold.current); s.id = -1; return }
      if (Math.abs(dx) > HOLD_SLOP || Math.abs(dy) > HOLD_SLOP) clearTimeout(hold.current)
      if (!swipeable || Math.abs(dx) <= ACTIVATE) return
      s.active = true
      try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId) } catch { /* not capturable */ }
    }
    const allowed = dx > 0 ? latest.current.canComplete : latest.current.canSnooze
    s.dx = allowed ? dx : 0
    const node = el.current
    if (!node) return
    clearTimeout(settle.current)
    node.style.transition = 'none'
    node.style.transform = `translateX(${s.dx * 0.6}px)`
    const pct = Math.min(30, Math.abs(s.dx) / 3)
    node.style.backgroundColor = s.dx === 0 ? '' : `color-mix(in srgb, var(${s.dx > 0 ? '--accent' : '--gold'}) ${pct}%, var(--surface))`
  }
  const cancel = () => { clearTimeout(hold.current); st.current.id = -1; if (st.current.active) { st.current.active = false; reset(true) } }

  return (
    <div ref={el} className={className} style={{ ...style, touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={cancel}
      onContextMenu={(e) => { if (enabled) { e.preventDefault(); onMenu() } }}
      onKeyDown={(e) => { if (enabled && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) { e.preventDefault(); onMenu() } }}
      onClickCapture={(e) => { if (st.current.moved) { e.stopPropagation(); e.preventDefault() } }}>
      {children}
    </div>
  )
}
