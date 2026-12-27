import { m, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { CardPreview } from '../../components/CardPreview'
import { drawCard } from '../../lib/shareCard'
import { Icon } from '../../icons'
import { BADGE_ORDER, type BadgeId, type Badges } from '../../domain/badges'
import { riseItem } from '../../motion/tokens'
import { badgeArt, badgeIcon, badgeNote, badgeTitle, badgesTitle, nextLabel } from './badgeCopy'
import { GOLD, fmtDate } from '../challenges/shared'

type Progress = Partial<Record<BadgeId, { have: number; need: number }>>

function Bar({ p }: { p: { have: number; need: number } }) {
  return (
    <span className="mt-2 block w-full">
      <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--muted)_25%,transparent)]"><span className="block h-full rounded-full" style={{ width: `${(p.have / p.need) * 100}%`, background: GOLD }} /></span>
      <span className="mt-1 block text-[12px] leading-4 text-muted">{p.have} of {p.need} days</span>
    </span>
  )
}

/** The gallery: earned medals in gold (tap one to share it again), the next one called out, and the rest locked. */
export function BadgesCard({ badges, progress = {}, userName }: { badges: Badges; progress?: Progress; userName?: string }) {
  const [sharing, setSharing] = useState<BadgeId | null>(null)
  // Kept after closing so the sheet can slide away with its content.
  const [shown, setShown] = useState<BadgeId>('first-perfect-day')
  const reduced = useReducedMotion()
  const locked = BADGE_ORDER.filter((id) => id !== badges.next && !badges.earned.some((b) => b.id === id))
  return (
    <m.section variants={riseItem(reduced)} aria-labelledby="progress-badges" data-testid="progress-badges">
      <h2 id="progress-badges" className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{badgesTitle}</h2>
      <ul className="grid grid-cols-2 gap-3">
        {badges.earned.map((b) => (
          <li key={b.id} data-testid="badge-earned" data-badge={b.id} className="card card-reward flex min-w-0 flex-col items-center text-center">
            <button type="button" onClick={() => { setShown(b.id); setSharing(b.id) }} className="flex min-h-12 w-full flex-col items-center">
            <span aria-hidden="true" className="grid size-16 place-items-center rounded-full ring-4 ring-[color-mix(in_srgb,var(--gold)_35%,transparent)]" style={{ background: GOLD, color: 'var(--on-gold)' }}><Icon name={badgeIcon[b.id]} size={30} /></span>
            <span className="mt-3 block text-[15px] font-semibold leading-5">{badgeTitle[b.id]}</span>
            <span className="mt-0.5 block text-[13px] leading-5 text-muted">{b.on ? `Earned ${fmtDate(b.on)}` : badgeNote[b.id]}</span>
            <span className="mt-2 block text-[13px] font-semibold text-accent">Share</span>
            </button>
          </li>
        ))}
      </ul>
      {badges.next && (
        <div data-testid="badge-next" data-badge={badges.next} className="mt-3 flex min-h-[72px] items-center gap-3 rounded-card border border-dashed border-[var(--muted)]/40 px-4 py-3">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-muted"><Icon name={badgeIcon[badges.next]} size={22} /></span>
          <span className="min-w-0"><span className="block text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{nextLabel}</span><span className="block text-[15px] font-semibold leading-5">{badgeTitle[badges.next]}</span><span className="block text-[13px] leading-5 text-muted">{badgeNote[badges.next]}</span>{progress[badges.next] && <Bar p={progress[badges.next]!} />}</span>
        </div>
      )}
      {locked.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-3">
          {locked.map((id) => (
            <li key={id} data-testid="badge-locked" data-badge={id} className="flex min-w-0 flex-col items-center rounded-card bg-tint px-2 py-3 text-center">
              <span aria-hidden="true" className="grid size-12 place-items-center rounded-full border-2 border-dashed border-[var(--muted)]/50 text-muted"><Icon name={badgeIcon[id]} size={22} /></span>
              <span className="mt-2 text-[13px] leading-4 text-muted">{badgeTitle[id]}</span>
              <span className="sr-only">Locked. {badgeNote[id]}</span>
              {progress[id] && <Bar p={progress[id]!} />}
            </li>
          ))}
        </ul>
      )}
      <CardPreview open={sharing !== null} onClose={() => setSharing(null)} title={badgeTitle[shown]} kind={badgeArt[shown]}
        draw={(ctx, o, c) => drawCard(ctx, badgeArt[shown], { headline: badgeTitle[shown], sub: badgeNote[shown], medal: shown.startsWith('streak-') ? shown.slice(7) : undefined, name: c.showName ? userName : undefined }, o)}
        hasName={!!userName} filename={`telos-${shown}.png`} message={`${badgeTitle[shown]} on Telos`} alt={`${badgeTitle[shown]} card`} />
    </m.section>
  )
}
