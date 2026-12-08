import type { ReactNode } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { ease } from '../motion/tokens'

/** Disclosure: height and opacity, never a snap. */
export function Collapsible({ open, children, id }: { open: boolean; children: ReactNode; id?: string }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <m.div id={id} key="c" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduced ? 0.15 : 0.25, ease: ease.out }} className="overflow-hidden">
          {children}
        </m.div>
      )}
    </AnimatePresence>
  )
}
