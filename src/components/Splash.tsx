import { AnimatePresence, m } from 'motion/react'
import { Logo } from './Logo'

/** Deep ink, the T, the gold goal line drawing itself, then a fade into the light app. */
export function Splash({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <m.div key="splash" role="presentation"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0C1424] text-[#EDEAE0]"
          initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
          <Logo height={132} drawLine />
          <p className="absolute bottom-[calc(48px+var(--safe-b))] text-sm opacity-70">Build days you can count on.</p>
        </m.div>
      )}
    </AnimatePresence>
  )
}
