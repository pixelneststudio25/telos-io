import type { ReactNode } from 'react'
import { m, useReducedMotion } from 'motion/react'
import { DigitRoll } from '../../components/DigitRoll'
import { GoalLine } from '../../components/GoalLine'
import { fromKey } from '../../domain/dates'
import { riseItem, stackParent } from '../../motion/tokens'
import type { DateKey, Season } from '../../domain/types'
import type { DayView } from '../../domain/today'

export const activeSeason = (seasons: Season[], key: DateKey): Season | undefined =>
  [...seasons].filter((s) => s.startsAt <= key && key <= s.endsAt).sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0]

export function sentence(v: DayView, isToday: boolean, isFuture: boolean): string {
  if (v.paused) return 'Habits are resting. Your streaks keep their place.'
  if (v.total === 0) return 'Nothing is scheduled.'
  if (isFuture) return `${v.total} ${v.total === 1 ? 'habit' : 'habits'} planned.`
  const left = v.total - v.done
  if (left === 0) return isToday ? 'Everything is done. Rest well.' : 'Every habit was done.'
  if (v.done === 0) return isToday ? 'A small start is still a start.' : 'Nothing was logged this day.'
  return isToday ? `${left} to go. One at a time.` : `${v.done} of ${v.total} were done.`
}

/** The peeking card row. Card one is always Today. Cards rise from below and stack into place. */
export function Carousel({ children }: { children: ReactNode[] }) {
  const reduced = useReducedMotion()
  const cards = children.filter(Boolean)
  return (
    <m.div variants={stackParent(reduced)} initial="hidden" animate="show" aria-label="Today at a glance" role="region"
      className="-mx-5 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ scrollPaddingInline: 20 }}>
      {cards.map((c, i) => (
        <m.div key={i} variants={riseItem(reduced)} className={`min-h-[132px] shrink-0 snap-start ${cards.length > 1 ? 'w-[84%]' : 'w-full'}`}>{c}</m.div>
      ))}
    </m.div>
  )
}

export function TodayCard({ view, label, streak, isToday, isFuture }: { view: DayView; label: string; streak: number; isToday: boolean; isFuture: boolean }) {
  // The header already carries the count and the goal line, so this card keeps one sentence and the streak.
  return (
    <article className="flex h-full min-h-[132px] flex-col rounded-card bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="serif mt-1 flex items-baseline gap-2 text-[30px] leading-[34px]">
        <DigitRoll value={isFuture ? 0 : view.done} />
        <span className="text-[18px] text-muted">of {view.total}</span>
      </p>
      <GoalLine value={isFuture || view.total === 0 ? 0 : view.done / view.total} complete={!isFuture && view.total > 0 && view.done === view.total} className="mt-3" label="Today’s progress" />
      <p className="mt-auto pt-3 text-[15px] leading-[22px]">{sentence(view, isToday, isFuture)}</p>
      {isToday && streak >= 2 && <p className="mt-0.5 text-sm text-muted">{streak}-day streak</p>}
    </article>
  )
}

export function SeasonCard({ season, on }: { season: Season; on: DateKey }) {
  const len = Math.round((fromKey(season.endsAt).getTime() - fromKey(season.startsAt).getTime()) / 86_400_000) + 1
  const day = Math.round((fromKey(on).getTime() - fromKey(season.startsAt).getTime()) / 86_400_000) + 1
  return (
    <article className="flex h-full min-h-[132px] flex-col rounded-card p-5" style={{ background: 'color-mix(in srgb, var(--accent) 11%, var(--surface))' }}>
      <p className="text-sm text-muted">Season</p>
      <h2 className="serif mt-1 text-[26px] leading-[30px]">{season.name}</h2>
      <p className="mt-1 text-[15px]">Day <DigitRoll value={day} /> of {len}</p>
      <GoalLine value={day / len} className="mt-auto" label="Season progress" />
      {season.intention && <p className="mt-3 text-sm text-muted">{season.intention}</p>}
    </article>
  )
}
