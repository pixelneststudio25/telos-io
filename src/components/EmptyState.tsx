import { m, useReducedMotion } from 'motion/react'
import stonePath from '../assets/stone-path.webp'
import { ease } from '../motion/tokens'

/** Line illustration drawn from the goal line and the T. The line draws itself in. */
export function GoalLineArt() {
  const reduced = useReducedMotion()
  const draw = { initial: { pathLength: reduced ? 1 : 0 }, animate: { pathLength: 1 }, transition: { duration: reduced ? 0.15 : 0.9, delay: 0.2, ease: ease.out } }
  return (
    <svg width="132" height="84" viewBox="0 0 132 84" fill="none" strokeLinecap="round" strokeWidth="1.75" aria-hidden="true" className="mx-auto">
      <path d="M46 14h40M66 14v38" stroke="var(--ink)" />
      <m.path d="M26 68h80" stroke="var(--accent)" {...draw} />
      <circle cx="106" cy="22" r="5" stroke="var(--ink)" />
      <circle cx="24" cy="42" r="3" stroke="var(--ink)" />
    </svg>
  )
}

/** One headline, one line of body, one verb button. Pale panel, then the button. */
export function EmptyState({ title, body, action, onAction }: { title: string; body: string; action: string; onAction: () => void }) {
  return (
    <section className="mt-6 rounded-[28px] bg-tint px-6 py-9 text-center">
      <img src={stonePath} alt="" className="h-28 w-full rounded-[20px] object-cover" />
      <h2 className="serif mt-4 text-[26px] leading-[30px]">{title}</h2>
      <p className="mx-auto mb-6 mt-1 max-w-[30ch] text-muted">{body}</p>
      <button onClick={onAction} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink active:scale-[0.98]">{action}</button>
    </section>
  )
}
