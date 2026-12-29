import { createPortal } from 'react-dom'
import { m, useReducedMotion } from 'motion/react'
import { Icon } from '../icons'
import { GoalLine } from './GoalLine'
import { useScrolled } from '../hooks/useScroll'
import { duration, ease } from '../motion/tokens'

export interface HeaderProgress { value: number; complete?: boolean }

const GOLD_FILL = 'linear-gradient(90deg, var(--gold-from), var(--gold-to))'

/**
 * Shared header for all four tabs: a large serif title and a live subline.
 * Once scrolled, the large block fades and a slim blurred bar takes over, with a goal line along its bottom edge. The goal line is decorative (the subline carries the numbers).
 */
export function ScreenHeader({ title, subline, progress, action, onTitle, eyebrow }: {
  title: string; subline?: string; progress?: HeaderProgress; action?: React.ReactNode; onTitle?: () => void; eyebrow?: React.ReactNode
}) {
  // 150px matches the prototype's compact-bar threshold (was 48px); the large title now fades on the same trigger.
  const scrolled = useScrolled(150)
  const reduced = useReducedMotion()
  const body = (
    <m.div key={`${title}|${subline}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.feedback + 0.05 }}>
      {eyebrow && !onTitle && <div className="mb-1">{eyebrow}</div>}
      <h1 className="serif text-[40px] leading-[44px] tracking-[-0.01em]">{title}</h1>
      {subline && <p className="mt-1 flex items-center gap-1.5 text-[15px] leading-6 text-muted">{subline}{onTitle && <Icon name="calendar" size={14} />}</p>}
    </m.div>
  )
  return (
    <>
      {createPortal(<m.div
        aria-hidden={!scrolled} data-testid="title-bar"
        className="pointer-events-none fixed inset-x-0 top-0 z-20 flex h-[46px] items-center justify-between bg-[color-mix(in_srgb,var(--bg)_78%,transparent)] px-5 pt-[var(--safe-t)]"
        style={{ boxSizing: 'content-box', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }}
        initial={false} animate={{ opacity: scrolled ? 1 : 0, y: scrolled || reduced ? 0 : -6 }} transition={{ duration: duration.move, ease: ease.out }}>
        <span className="font-medium text-[15px]">{title}</span>
        {progress && <span className="tabular-nums text-[14px] text-muted">{Math.round(progress.value * 100)}%</span>}
        {progress && <div aria-hidden="true" className="absolute inset-x-0 bottom-0"><GoalLine value={progress.value} complete={progress.complete} sweep={false} fill={GOLD_FILL} track="transparent" label="Day progress" className="!h-[2px] !rounded-none" /></div>}
      </m.div>, document.body)}
      {eyebrow && onTitle && <div className="mt-7">{eyebrow}</div>}
      <header className={`${eyebrow && onTitle ? 'mt-3' : 'mt-7'} on-photo flex items-start justify-between gap-3`}>
        <m.div initial={false} animate={{ opacity: scrolled ? 0 : 1 }} transition={{ duration: duration.feedback }}>
          {onTitle
            ? <button onClick={onTitle} aria-label={`${title}, ${subline ?? ''}. Open calendar`} className="-m-1 block rounded-control p-1 text-left">{body}</button>
            : body}
        </m.div>
        {action && <div className="-mt-0.5 shrink-0">{action}</div>}
      </header>
    </>
  )
}
