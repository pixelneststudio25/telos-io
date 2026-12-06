import { m, useReducedMotion } from 'motion/react'
import { Icon } from '../../icons'
import type { Badges } from '../../domain/badges'
import { riseItem } from '../../motion/tokens'
import { badgeIcon, badgeNote, badgeTitle, badgesTitle, nextLabel } from './badgeCopy'
import { GOLD, fmtDate } from '../challenges/shared'

/** Hidden until the first badge is earned. After that: everything earned, and only the single next one teased. */
export function BadgesCard({ badges }: { badges: Badges }) {
  const reduced = useReducedMotion()
  if (!badges.earned.length) return null
  return (
    <m.section variants={riseItem(reduced)} aria-labelledby="progress-badges" data-testid="progress-badges">
      <h2 id="progress-badges" className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{badgesTitle}</h2>
      <ul className="grid grid-cols-2 gap-3">
        {badges.earned.map((b) => (
          <li key={b.id} data-testid="badge-earned" data-badge={b.id} className="flex min-w-0 flex-col items-start rounded-card bg-surface p-4">
            <span aria-hidden="true" className="grid size-11 place-items-center rounded-full" style={{ background: GOLD, color: 'var(--on-gold)' }}><Icon name={badgeIcon[b.id]} size={22} /></span>
            <span className="mt-3 block text-[15px] font-semibold leading-5">{badgeTitle[b.id]}</span>
            <span className="mt-0.5 block text-[13px] leading-5 text-muted">{b.on ? `Earned ${fmtDate(b.on)}` : badgeNote[b.id]}</span>
          </li>
        ))}
      </ul>
      {badges.next && (
        <div data-testid="badge-next" data-badge={badges.next} className="mt-3 flex min-h-[72px] items-center gap-3 rounded-card border border-dashed border-[var(--muted)]/40 px-4 py-3">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-muted"><Icon name={badgeIcon[badges.next]} size={22} /></span>
          <span className="min-w-0"><span className="block text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{nextLabel}</span><span className="block text-[15px] font-semibold leading-5">{badgeTitle[badges.next]}</span><span className="block text-[13px] leading-5 text-muted">{badgeNote[badges.next]}</span></span>
        </div>
      )}
    </m.section>
  )
}
