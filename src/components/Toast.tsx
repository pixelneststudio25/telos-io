import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { duration, spring } from '../motion/tokens'

export interface ToastInput { message: string; action?: { label: string; onClick: () => void } }
interface Item extends ToastInput { id: number }
const Ctx = createContext<(t: ToastInput) => void>(() => {})
export const useToast = () => useContext(Ctx)
export const TOAST_MS = 3000

/** One toast at a time, above the nav bar, auto-dismisses in 3 s, swipe sideways to dismiss, Undo where reversible. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<Item | null>(null)
  const id = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const dismiss = useCallback(() => { clearTimeout(timer.current); setItem(null) }, [])
  const show = useCallback((t: ToastInput) => {
    clearTimeout(timer.current)
    setItem({ ...t, id: ++id.current })
    timer.current = setTimeout(() => setItem(null), TOAST_MS)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <Ctx.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--bottom-space)+16px)] z-[60] flex justify-center px-5">
        <AnimatePresence mode="wait">
          {item && (
            <m.div key={item.id} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.6}
              onDragEnd={(_, i) => { if (Math.abs(i.offset.x) > 80 || Math.abs(i.velocity.x) > 500) dismiss() }}
              initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0, transition: spring.soft }} exit={{ opacity: 0, transition: { duration: duration.feedback + 0.05 } }}
              className="pointer-events-auto flex items-center gap-4 rounded-control bg-ink px-4 py-3 text-sm font-medium text-on-ink shadow-[var(--shadow-float)]">
              <span>{item.message}</span>
              {item.action && <button onClick={() => { item.action!.onClick(); dismiss() }} className="-my-2 -mr-2 min-h-11 px-2 font-semibold underline underline-offset-4">{item.action.label}</button>}
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}
