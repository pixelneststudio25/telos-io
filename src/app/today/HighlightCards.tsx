import type { ReactNode } from 'react'
import { GoalLine } from '../../components/GoalLine'
import type { BadgeHighlight, RecapHighlight, SpotlightHighlight, YesterdayHighlight } from '../../domain/highlights'
import { Icon } from '../../icons'
import { badgeIcon, badgeTitle } from '../progress/badgeCopy'
import { recapBest, recapHeadline, recapKicker, recapPerfect } from '../progress/insightCopy'
import { badgeKicker, badgeProgressLabel, badgeProgressLine, detailsHint, nudgeLine, reflectHint, reflectKicker, reflectLine, spotlightKicker, spotlightLabel, spotlightLine, spotlightSentence, strongestLine, yesterdayKicker, yesterdaySentence } from './highlightCopy'

/** A whole card is one tap target that opens its detail sheet. The hint is for screen readers only. */
function Tap({ onOpen, children, hint = detailsHint }: { onOpen: () => void; children: ReactNode; hint?: string }) {
  return (
    <button type="button" onClick={onOpen} className="relative block h-full w-full rounded-card text-left">
      {children}
      <span className="sr-only"> {hint}</span>
      <span aria-hidden="true" className="absolute right-3 top-4 text-muted"><Icon name="chevronRight" size={18} /></span>
    </button>
  )
}

export function YesterdayCard({ h, onOpen }: { h: YesterdayHighlight; onOpen: () => void }) {
  return (
    <Tap onOpen={onOpen}>
      <article data-testid="yesterday-card" className="flex h-full min-h-[132px] flex-col rounded-card bg-surface p-5">
        <p className="text-sm text-muted">{yesterdayKicker}</p>
        <p className="serif mt-1 flex items-baseline gap-2 text-[30px] leading-[34px]">{h.done}<span className="text-[18px] text-muted">of {h.total}</span></p>
        <p className="mt-auto pt-3 text-[15px] leading-[22px]">{yesterdaySentence(h)}</p>
        {h.strongest && <p className="mt-0.5 text-sm text-muted">{strongestLine(h.strongest)}</p>}
      </article>
    </Tap>
  )
}

export function RecapSummaryCard({ r, onOpen }: { r: RecapHighlight; onOpen: () => void }) {
  return (
    <Tap onOpen={onOpen}>
      <article data-testid="recap-card" className="flex h-full min-h-[132px] flex-col rounded-card p-5" style={{ background: 'color-mix(in srgb, var(--accent) 7%, var(--surface))' }}>
        <p className="pr-6 text-sm text-muted">{recapKicker(r.week)}</p>
        <p className="serif mt-1 text-[24px] leading-[30px]">{recapHeadline(r.week)}</p>
        <p className="mt-1 text-[15px] leading-6 text-muted">{recapPerfect(r.week.perfectDays)}{r.best ? ` · ${recapBest(r.best.name)}` : ''}</p>
        {r.nudge && <p className="mt-auto pt-2 text-[15px] leading-[22px]">{nudgeLine(r.nudge.name)}</p>}
      </article>
    </Tap>
  )
}

export function NextBadgeCard({ b, onOpen }: { b: BadgeHighlight; onOpen: () => void }) {
  return (
    <Tap onOpen={onOpen}>
      <article data-testid="badge-card" data-badge={b.id} className="flex h-full min-h-[132px] gap-4 rounded-card bg-surface p-5">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-sm text-muted">{badgeKicker}</p>
          <p className="serif mt-1 text-[22px] leading-[28px]">{badgeTitle[b.id]}</p>
          <p className="mt-1 text-[15px] leading-[22px]">{badgeProgressLine(b)}</p>
          <GoalLine value={b.current / b.target} className="mt-auto" label={badgeProgressLabel(b)} />
        </div>
        <span aria-hidden="true" className="mt-5 grid size-11 shrink-0 place-items-center self-start rounded-full bg-tint text-muted"><Icon name={badgeIcon[b.id]} size={22} /></span>
      </article>
    </Tap>
  )
}

export function SpotlightCard({ s, onOpen }: { s: SpotlightHighlight; onOpen: () => void }) {
  return (
    <Tap onOpen={onOpen}>
      <article data-testid="spotlight-card" data-habit={s.id} className="flex h-full min-h-[132px] gap-4 rounded-card bg-surface p-5">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-sm text-muted">{spotlightKicker}</p>
          <p className="serif mt-1 truncate text-[22px] leading-[28px]">{s.name}</p>
          <p className="mt-1 text-[15px] leading-[22px]">{spotlightLine(s)}. {spotlightSentence(s)}</p>
          <GoalLine value={s.done / s.eligible} className="mt-auto" label={spotlightLabel} />
        </div>
        <span aria-hidden="true" className="mt-5 grid size-11 shrink-0 place-items-center self-start rounded-full bg-tint text-muted"><Icon name="star" size={22} /></span>
      </article>
    </Tap>
  )
}

export function ReflectCard({ title, onOpen }: { title: string; onOpen: () => void }) {
  return (
    <Tap onOpen={onOpen} hint={reflectHint}>
      <article data-testid="reflect-card" className="flex h-full min-h-[132px] flex-col rounded-card p-5" style={{ background: 'color-mix(in srgb, var(--accent) 7%, var(--surface))' }}>
        <p className="pr-6 text-sm text-muted">{reflectKicker}</p>
        <p className="serif mt-1 text-[22px] leading-[28px]">{title}</p>
        <p className="mt-auto pt-3 text-[15px] leading-[22px] text-muted">{reflectLine}</p>
      </article>
    </Tap>
  )
}
