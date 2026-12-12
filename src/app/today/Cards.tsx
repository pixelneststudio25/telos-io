import { useEffect, useRef, type ReactNode } from 'react'
import { m, useReducedMotion } from 'motion/react'
import { CountdownBorder } from '../../components/CountdownBorder'
import { DigitRoll } from '../../components/DigitRoll'
import { GoalLine } from '../../components/GoalLine'
import { ProgressRing } from '../../components/ProgressRing'
import { fromKey } from '../../domain/dates'
import { useCarouselAutoplay } from '../../hooks/useCarouselAutoplay'
import { ease, riseItem, stackParent } from '../../motion/tokens'
import type { DateKey, Season } from '../../domain/types'
import type { DayView } from '../../domain/today'

export const activeSeason = (seasons: Season[], key: DateKey): Season | undefined =>
  [...seasons].filter((s) => s.startsAt <= key && key <= s.endsAt && (!s.endedAt || key < s.endedAt)).sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0]

export function sentence(v: DayView, isToday: boolean, isFuture: boolean): string {
  if (v.paused) return 'Habits are resting. Your streaks keep their place.'
  if (v.total === 0) return 'Nothing is scheduled.'
  if (isFuture) return `${v.total} ${v.total === 1 ? 'habit' : 'habits'} planned.`
  const left = v.total - v.done
  if (left === 0) return isToday ? 'Everything is done. Rest well.' : 'Every habit was done.'
  if (v.done === 0) return isToday ? 'A small start is still a start.' : 'Nothing was logged this day.'
  return isToday ? `${left} to go. One at a time.` : `${v.done} of ${v.total} were done.`
}

/**
 * The peeking card row. Card one is always Today. Cards rise from below on first mount; after that the
 * active card holds full scale/opacity while the rest recede (spec 5.4). Autoplays through the set once,
 * then holds on whichever card it lands on. Any interaction with the strip stops it for the session.
 */
export function Carousel({ children, heroComplete = false, autoplay }: { children: ReactNode[]; heroComplete?: boolean; autoplay?: { max?: number; allowed?: boolean; onStart?: () => void } }) {
  const reduced = useReducedMotion()
  const cards = children.filter(Boolean)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])
  const { active, setActive, playing, held, stopAutoplay } = useCarouselAutoplay(scrollerRef, cards.length, reduced, autoplay)

  // Keep `active` honest if the user drags the strip by hand (autoplay only ever calls scrollTo itself).
  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const w = (cardRefs.current[0]?.getBoundingClientRect().width ?? 0) + 12
        if (w <= 0) return
        const i = Math.max(0, Math.min(cards.length - 1, Math.round(el.scrollLeft / w)))
        setActive((prev) => (prev === i ? prev : i))
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => { el.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame) }
  }, [cards.length, setActive])

  return (
    <div>
      <m.div ref={scrollerRef} variants={stackParent(reduced)} initial="hidden" animate="show" aria-label="Today at a glance" role="region"
        className="-mx-5 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ scrollPaddingInline: 20 }} onPointerDown={stopAutoplay} onKeyDown={stopAutoplay}>
        {cards.map((c, i) => (
          <m.div key={i} ref={(n) => { cardRefs.current[i] = n }} variants={riseItem(reduced)}
            className={`relative min-h-[132px] shrink-0 snap-start ${cards.length > 1 ? 'w-[84%]' : 'w-full'}`}>
            <m.div className="h-full" animate={{ scale: i === active ? 1 : 0.96, opacity: i === active ? 1 : 0.75 }}
              transition={{ duration: 0.5, ease: ease.out }}>
              {c}
            </m.div>
            <CountdownBorder cardRef={{ current: cardRefs.current[i] }} active={i === active} playing={playing && i === active}
              held={held} complete={i === 0 && heroComplete} reducedMotion={reduced} />
          </m.div>
        ))}
      </m.div>
      {cards.length > 1 && (
        <div className="mt-1 flex justify-center gap-1.5" aria-hidden="true">
          {cards.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === active ? 'w-[18px] bg-accent' : 'w-1.5 bg-[color-mix(in_srgb,var(--muted)_35%,transparent)]'}`} />
          ))}
        </div>
      )}
    </div>
  )
}

export function TodayCard({ view, label, streak, isToday, isFuture, hour = 0 }: { view: DayView; label: string; streak: number; isToday: boolean; isFuture: boolean; hour?: number }) {
  const ratio = isFuture || view.total === 0 ? 0 : view.done / view.total
  const complete = !isFuture && view.total > 0 && view.done === view.total
  return (
    <article className="flex h-full min-h-[132px] gap-4 rounded-card bg-surface p-5">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm text-muted">{label}</p>
        <p className="serif mt-1 flex items-baseline gap-2 text-[30px] leading-[34px]">
          <DigitRoll value={isFuture ? 0 : view.done} />
          <span className="text-[18px] text-muted">of {view.total}</span>
        </p>
        <p className="mt-auto pt-3 text-[15px] leading-[22px]">{sentence(view, isToday, isFuture)}</p>
        {isToday && streak >= 2 && (
          <p className="mt-0.5 text-sm text-muted">{streak}-day streak{hour >= 18 && view.total - view.done > 0 && ` · finish ${view.total - view.done} more to keep it`}</p>
        )}
      </div>
      <div className="shrink-0 self-start">
        <ProgressRing value={ratio} complete={complete} label="Today’s progress" />
      </div>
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
