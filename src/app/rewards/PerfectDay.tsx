import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { useStageBusy } from '../../lib/stage'
import summit from '../../assets/summit.webp'

/** Lets the tick and the count-up land first. */
export const PERFECT_DELAY_MS = 700
export const PERFECT_MS = 2800
const COLORS = ['var(--gold)', '#3FC1B4', '#ffffff', '#ff8a65']

/**
 * The full-screen moment for a perfect day. It never blocks a tap and leaves by itself, so it can't get in the way of
 * Undo, a level up or a badge. Reduced motion keeps the picture and words, with no falling pieces.
 */
export default function PerfectDay({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion()
  const done = useRef(onDone)
  done.current = onDone
  // A bigger celebration (a badge sheet, a milestone, a level) takes the picture's place rather than sitting on it.
  const busy = useStageBusy()
  useEffect(() => { if (busy) done.current() }, [busy])
  useEffect(() => {
    const t = setTimeout(() => done.current(), PERFECT_DELAY_MS + PERFECT_MS)
    return () => clearTimeout(t)
  }, [])
  if (busy) return null
  return (
    <div data-testid="perfect-day" className="perfect-day pointer-events-none fixed inset-0 z-30 overflow-hidden text-white">
      <img src={summit} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(5_10_18/0.15),rgb(5_10_18/0.75))]" />
      {!reduced && Array.from({ length: 36 }, (_, i) => (
        <span key={i} aria-hidden="true" className="confetti" style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${PERFECT_DELAY_MS + (i % 9) * 90}ms` }} />
      ))}
      <div role="status" className="absolute inset-x-6 bottom-[22%] text-center [text-shadow:0_2px_12px_rgb(0_0_0/0.6)]">
        <p className="serif text-[40px] leading-[44px]">Summit reached</p>
        <p className="mt-2 text-[17px] font-medium">Every habit done today.</p>
      </div>
    </div>
  )
}
