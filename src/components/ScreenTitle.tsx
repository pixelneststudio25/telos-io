import { createPortal } from 'react-dom'
import { m, useReducedMotion } from 'motion/react'
import { Icon } from '../icons'
import { useScrolled } from '../hooks/useScroll'
import { duration, ease } from '../motion/tokens'

/**
 * Large collapsing title. The big title sits in the page; once scrolled, a blurred top bar
 * fades in with the title centered and small.
 */
export function ScreenTitle({ title, caption, action, onTitle }: { title: string; caption?: string; action?: React.ReactNode; onTitle?: () => void }) {
  const scrolled = useScrolled(48)
  const reduced = useReducedMotion()
  return (
    <>
      {createPortal(<m.div
        aria-hidden={!scrolled} data-testid="title-bar"
        className="pointer-events-none fixed inset-x-0 top-0 z-20 flex h-12 items-center justify-center bg-[color-mix(in_srgb,var(--bg)_78%,transparent)] pt-[var(--safe-t)] backdrop-blur-xl"
        style={{ boxSizing: 'content-box' }}
        initial={false} animate={{ opacity: scrolled ? 1 : 0, y: scrolled || reduced ? 0 : -6 }} transition={{ duration: duration.move, ease: ease.out }}>
        <span className="text-base font-semibold">{title}</span>
      </m.div>, document.body)}
      <header className="mt-5 flex items-end justify-between gap-3">
        <m.div className="on-photo" initial={false} animate={{ opacity: scrolled ? 0 : 1 }} transition={{ duration: duration.feedback }}>
          {(() => {
            const text = (
              <m.div key={`${title}|${caption}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.feedback + 0.05 }}>
                <h1 className="serif text-[34px] leading-[38px]">{title}</h1>
                {caption && <p className="flex items-center gap-1.5 text-sm text-muted">{caption}{onTitle && <Icon name="calendar" size={14} />}</p>}
              </m.div>
            )
            return onTitle
              ? <button onClick={onTitle} aria-label={`${title}, ${caption ?? ''}. Open calendar`} className="-m-1 block rounded-control p-1 text-left">{text}</button>
              : text
          })()}
        </m.div>
        {action}
      </header>
    </>
  )
}
