import { AnimatePresence, m } from 'motion/react'
import { Logo } from './Logo'

/** Deep ink, the T, the gold goal line drawing itself, then a fade into the light app. */
export function Splash({ visible }: { visible: boolean }) {
  // First run: no intro, only the app’s own background until Welcome is ready.
  let returning = false
  try { returning = localStorage.getItem('telos.returning') === '1' } catch { /* storage unavailable */ }
  return (
    <AnimatePresence>
      {visible && (
        <m.div key="splash" role="presentation"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--bg)] text-ink"
          initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
          {returning && <Logo height={96} drawLine />}
          {returning && <p className="absolute bottom-[calc(48px+var(--safe-b))] text-sm opacity-70">Build days you can count on.</p>}
        </m.div>
      )}
    </AnimatePresence>
  )
}
