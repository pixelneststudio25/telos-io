import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { ease } from '../motion/tokens'

/** Day complete: the goal line sweeps gold across the top edge of the screen, once, under 700 ms. Quiet reward style never renders it. */
export function DayCompleteSweep({ fire }: { fire: number }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence>
      {fire > 0 && (
        <m.div key={fire} aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-[var(--safe-t)] z-[70] h-[3px] origin-left"
          style={{ background: 'linear-gradient(90deg, var(--gold-from), var(--gold-to))', boxShadow: '0 0 18px 2px rgb(217 169 46 / 0.55)' }}
          initial={reduced ? { opacity: 0 } : { scaleX: 0, opacity: 1 }}
          animate={reduced ? { opacity: [0, 1, 0] } : { scaleX: 1, opacity: [1, 1, 0] }}
          transition={{ duration: reduced ? 0.45 : 0.7, ease: ease.out, times: [0, 0.6, 1] }} />
      )}
    </AnimatePresence>
  )
}
