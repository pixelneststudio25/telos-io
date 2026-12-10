import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from 'react'

export const LONG_PRESS_MS = 500
const MOVE_TOLERANCE = 8

/**
 * Long-press for a list row. A finger that moves more than a few pixels is a scroll, not a press, and cancels it.
 * After the press fires, the click that follows the finger lifting is swallowed, so the row does not also open.
 * Keyboard and screen-reader users get the same result from the visible Select button.
 */
export function useLongPress(onPress: () => void, ms = LONG_PRESS_MS) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const cb = useRef(onPress)
  cb.current = onPress
  const cancel = useCallback(() => { clearTimeout(timer.current); start.current = null }, [])
  const onPointerDown = useCallback((e: ReactPointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    fired.current = false
    start.current = { x: e.clientX, y: e.clientY }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { fired.current = true; start.current = null; cb.current() }, ms)
  }, [ms])
  const onPointerMove = useCallback((e: ReactPointerEvent) => {
    const s = start.current
    if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) cancel()
  }, [cancel])
  /** True once, right after a long press fired: the caller skips its normal click. */
  const consumeClick = useCallback(() => { const was = fired.current; fired.current = false; return was }, [])
  return { handlers: { onPointerDown, onPointerMove, onPointerUp: cancel, onPointerCancel: cancel, onPointerLeave: cancel, onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() }, consumeClick }
}
