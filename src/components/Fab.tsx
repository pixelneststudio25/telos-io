import { m } from 'motion/react'
import { useScrolled } from '../hooks/useScroll'
import { Icon } from '../icons'
import { spring } from '../motion/tokens'

/** Floating Add button. Hides while scrolling down, returns on scroll up. The plus rotates 45 degrees while the sheet is open. */
export function Fab({ hidden, open, side, onClick, label = 'Add habit' }: { label?: string; hidden: boolean; open: boolean; side: 'left' | 'right'; onClick: () => void }) {
  // Smaller once the list has moved, so less of a row sits under it.
  const compact = useScrolled(24)
  return (
    <m.button
      aria-label={label} data-tour="add" aria-expanded={open} aria-hidden={hidden || undefined} tabIndex={hidden ? -1 : 0} onClick={onClick}
      initial={false} animate={{ y: hidden ? 28 : 0, scale: hidden ? 0.9 : compact ? 0.86 : 1, opacity: hidden ? 0 : 1 }} transition={spring.soft}
      whileTap={{ scale: 0.94 }}
      style={{ pointerEvents: hidden ? 'none' : 'auto' }}
      className={`fixed z-20 grid size-14 place-items-center rounded-full bg-ink text-on-ink shadow-[0_12px_28px_-8px_rgb(15_27_51/0.5)] bottom-[calc(var(--bottom-space)+20px+var(--lift,0px))] transition-[bottom] duration-300 ${side === 'right' ? 'right-[max(20px,calc(50%-220px))]' : 'left-[max(20px,calc(50%-220px))]'}`}>
      <m.span animate={{ rotate: open ? 45 : 0 }} transition={spring.soft} className="grid"><Icon name="plus" size={24} /></m.span>
    </m.button>
  )
}
