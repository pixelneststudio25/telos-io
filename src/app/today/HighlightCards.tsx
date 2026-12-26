import type { ReactNode } from 'react'
import night from '../../assets/night.webp'
import type { Habit } from '../../domain/types'
import { Icon as AnyIcon, type IconName } from '../../icons'
import { GoalLine } from '../../components/GoalLine'
import type { BadgeHighlight, RecapHighlight, SpotlightHighlight, YesterdayHighlight } from '../../domain/highlights'
import { Icon } from '../../icons'
import { badgeIcon, badgeTitle } from '../progress/badgeCopy'
import { recapBest, recapHeadline, recapKicker, recapPerfect } from '../progress/insightCopy'
import { badgeKicker, badgeProgressLabel, badgeProgressLine, detailsHint, nudgeLine, reflectHint, reflectKicker, reflectLine, spotlightKicker, spotlightLabel, spotlightLine, spotlightSentence, strongestLine, yesterdayKicker, yesterdaySentence } from './highlightCopy'

/** A whole card is one tap target that opens its detail sheet. The hint is for screen readers only. */
function Tap({ onOpen, children, hint = detailsHint, light = false }: { onOpen: () => void; children: ReactNode; hint?: string; light?: boolean }) {
  return (
    <button type="button" onClick={onOpen} className="relative block h-full w-full rounded-card text-left">
      {children}
      <span className="sr-only"> {hint}</span>
      <span aria-hidden="true" className={`absolute right-3 top-4 ${light ? 'text-white' : 'text-muted'}`}><Icon name="chevronRight" size={18} /></span>
    </button>
  )
}

export function YesterdayCard({ h, onOpen }: { h: YesterdayHighlight; onOpen: () => void }) {
  return (
    <Tap onOpen={onOpen}>
      <article data-testid="yesterday-card" className="flex h-full min-h-[132px] flex-col rounded-card bg-surface p-5">
        <p className="text-sm text-muted">{yesterdayKicker}</p>
        <p className="serif mt-1 flex items-baseline gap-2 text-[30px] leading-[34px]">{h.done}<span className="text-[18px] text-muted">of {h.total}</span></p>
        {h.total > 0 && <div aria-hidden="true" className="mt-2 flex flex-wrap gap-1.5">
          {Array.from({ length: Math.min(h.total, 14) }, (_, i) => <span key={i} className={`size-3.5 rounded-full border-2 border-[var(--progress)] ${i < h.done ? 'bg-[var(--progress)]' : ''}`} />)}
        </div>}
        <p className="mt-auto pt-3 text-[15px] leading-[22px]">{yesterdaySentence(h)}</p>
        {h.strongest && <p className="mt-0.5 text-sm text-muted">{strongestLine(h.strongest)}</p>}
      </article>
    </Tap>
  )
}

export function RecapSummaryCard({ r, days = [], onOpen }: { r: RecapHighlight; days?: number[]; onOpen: () => void }) {
  return (
    <Tap onOpen={onOpen}>
      <article data-testid="recap-card" className="flex h-full min-h-[132px] flex-col rounded-card p-5" style={{ background: 'color-mix(in srgb, var(--accent) 7%, var(--surface))' }}>
        <p className="pr-6 text-sm text-muted">{recapKicker(r.week)}</p>
        <div className="mt-1 flex items-end justify-between gap-3">
          <p className="serif text-[22px] leading-[28px]">{recapHeadline(r.week)}</p>
          <div aria-hidden="true" data-testid="recap-bars" className="flex h-10 shrink-0 items-end gap-1">
            {days.map((v, i) => <span key={i} className="w-1.5 rounded-full bg-[var(--progress)]" style={{ height: `${Math.max(12, v * 100)}%`, opacity: v ? 1 : 0.3 }} />)}
          </div>
        </div>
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
        <span aria-hidden="true" className="mt-5 grid size-14 shrink-0 place-items-center self-start rounded-full bg-[linear-gradient(145deg,var(--gold-from),var(--gold-to))] text-[var(--on-gold)] ring-4 ring-[color-mix(in_srgb,var(--gold)_25%,transparent)]"><Icon name={badgeIcon[b.id]} size={28} /></span>
      </article>
    </Tap>
  )
}

export function SpotlightCard({ s, habit, onOpen }: { s: SpotlightHighlight; habit?: Pick<Habit, 'hue' | 'icon'>; onOpen: () => void }) {
  const hue = habit?.hue ?? 190
  return (
    <Tap onOpen={onOpen}>
      <article data-testid="spotlight-card" data-habit={s.id} className="relative flex h-full min-h-[132px] gap-4 overflow-hidden rounded-card p-5" style={{ background: `color-mix(in srgb, hsl(${hue} 60% 50%) 18%, var(--surface))` }}>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-sm text-muted">{spotlightKicker}</p>
          <p className="serif mt-1 truncate text-[22px] leading-[28px]">{s.name}</p>
          <p className="mb-3 mt-1 text-[15px] leading-[22px]">{spotlightLine(s)}. {spotlightSentence(s)}</p>
          <GoalLine value={s.done / s.eligible} className="mt-auto" label={spotlightLabel} />
        </div>
        <span aria-hidden="true" className="mt-6 shrink-0 self-start" style={{ color: `hsl(${hue} 55% var(--lightness))` }}><AnyIcon name={(habit?.icon ?? 'star') as IconName} size={56} /></span>
      </article>
    </Tap>
  )
}

export function ReflectCard({ title, onOpen }: { title: string; onOpen: () => void }) {
  return (
    <Tap onOpen={onOpen} hint={reflectHint} light>
      <article data-testid="reflect-card" className="flex h-full min-h-[132px] flex-col rounded-card bg-cover bg-center p-5 text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.8)]" style={{ backgroundImage: `linear-gradient(rgb(8 14 32 / 0.45), rgb(8 14 32 / 0.7)), url(${night})` }}>
        <p className="pr-6 text-sm">{reflectKicker}</p>
        <p className="serif mt-1 text-[22px] leading-[28px]">{title}</p>
        <p className="mt-auto pt-3 text-[15px] leading-[22px]">{reflectLine}</p>
      </article>
    </Tap>
  )
}
