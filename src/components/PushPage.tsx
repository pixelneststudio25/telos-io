import { m, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { SubHeading } from '../app/challenges/shared'
import { duration, ease } from '../motion/tokens'

/**
 * A subscreen that pushes in from the right (depth). Focus moves to its title. A swipe from the left edge goes back.
 * The page below is swapped out rather than kept under it, the same way Progress and Habits push their pages.
 */
export function PushPage({ title, detail, onBack, children }: { title: string; detail?: string; onBack: () => void; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <m.div initial={reduced ? { opacity: 0 } : { opacity: 0, transform: 'translateX(24%)' }} animate={reduced ? { opacity: 1 } : { opacity: 1, transform: 'translateX(0%)' }} transition={{ duration: reduced ? duration.feedback : 0.24, ease: ease.out }}>
      <SubHeading title={title} detail={detail} onBack={onBack} />
      {children}
      <m.div aria-hidden="true" data-testid="edge-swipe" className="fixed bottom-0 left-0 top-0 z-30 w-5" style={{ touchAction: 'pan-y' }}
        onPanEnd={(_, info) => { if (info.offset.x > 72 && Math.abs(info.offset.y) < 60) onBack() }} />
    </m.div>
  )
}
