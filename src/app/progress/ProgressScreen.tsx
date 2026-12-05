import { m, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { DigitRoll } from '../../components/DigitRoll'
import { EmptyState } from '../../components/EmptyState'
import { GoalLine } from '../../components/GoalLine'
import { ScreenHeader, type HeaderProgress } from '../../components/ScreenHeader'
import { ProgressSkeleton } from '../../components/Skeleton'
import { MIN_ELIGIBLE_DAYS, lastCompletedWeekStart, perHabitConsistency, rangeStats, weeklyRollup, type RangeKey, type RangeStats } from '../../domain/progress'
import type { Data, DateKey } from '../../domain/types'
import { riseItem, stackParent } from '../../motion/tokens'
import type { TabId } from '../../components/Nav'
import { Screen, forceSkeleton } from '../Screens'
import { heroSentence, honestCopy, liveSummary, rangeLong } from './copy'
import { HabitBars } from './HabitBars'
import { Heatmap } from './Heatmap'
import { InsightCard } from './InsightCard'
import { RecapCard } from './RecapCard'
import { useInsight } from './useInsight'
import { RangeControl } from './RangeControl'

function Tile({ label, value, note, item }: { label: string; value: number | string; note: string; item: ReturnType<typeof riseItem> }) {
  return (
    <m.div variants={item} className="rounded-card bg-tint p-4" data-testid="progress-tile">
      <p className="text-[13px] leading-5 text-muted">{label}</p>
      <p className="serif mt-1 text-[34px] leading-[40px]"><DigitRoll value={value} /></p>
      <p className="mt-0.5 text-[13px] leading-5 text-muted">{note}</p>
    </m.div>
  )
}

function Hero({ s, onlyWeekly, item }: { s: RangeStats; onlyWeekly: boolean; item: ReturnType<typeof riseItem> }) {
  const honest = s.rate === null
  const copy = honestCopy(s, onlyWeekly)
  return (
    <m.section variants={item} className="mt-7 min-h-[188px]" aria-labelledby="progress-hero-label">
      <p id="progress-hero-label" className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Consistency · {rangeLong(s.range)}</p>
      {honest ? (
        <div data-testid="progress-honest">
          <h2 className="serif mt-2 text-[34px] leading-[38px]">{copy.title}</h2>
          <p className="mt-2 max-w-[32ch] text-[17px] leading-6 text-muted">{copy.body}</p>
          {!onlyWeekly && <div className="mt-5 w-28"><GoalLine value={Math.min(s.eligibleDays, MIN_ELIGIBLE_DAYS) / MIN_ELIGIBLE_DAYS} sweep={false} label="Days until your percentage appears" /></div>}
        </div>
      ) : (
        <div data-testid="progress-rate">
          <p className="serif mt-1 flex items-baseline text-[96px] leading-[104px] tracking-[-0.02em]">
            <DigitRoll value={s.rate as number} /><span className="ml-1 text-[40px] leading-[48px] text-muted" aria-hidden="true">%</span>
          </p>
          <p className="mt-1 max-w-[30ch] text-[17px] leading-6 text-muted">{heroSentence(s.rate as number)}</p>
          <div className="mt-5 w-28"><GoalLine value={(s.rate as number) / 100} complete={s.rate === 100} sweep={false} thick fill="var(--accent)" label="Consistency" /></div>
        </div>
      )}
    </m.section>
  )
}

export function ProgressScreen({ goTo, progress, todayLabel, data, today, onOpenHabit }: {
  goTo: (t: TabId) => void; progress?: HeaderProgress; todayLabel?: string; data: Data; today: DateKey
  /** Opens a habit's detail. Used by the per-habit bars. */
  onOpenHabit?: (habitId: string) => void
}) {
  const reduced = useReducedMotion()
  const [range, setRange] = useState<RangeKey>('week')
  const stats = useMemo(() => rangeStats(data, range, today), [data, range, today])
  const bars = useMemo(() => perHabitConsistency(data, range, today), [data, range, today])
  const insight = useInsight(data, today)
  const recap = useMemo(() => weeklyRollup(data, lastCompletedWeekStart(today, data.settings.weekStart), today), [data, today])
  const item = riseItem(reduced)
  const header = <ScreenHeader title="Progress" subline={todayLabel ?? 'Your weeks, at a glance'} progress={progress} />
  const hasHabits = data.habits.length > 0
  const onlyWeekly = hasHabits && data.habits.every((h) => !!h.weeklyTarget)

  return (
    <Screen id="progress">
      {forceSkeleton() ? <ProgressSkeleton /> : !hasHabits ? (
        <>
          {header}
          <EmptyState title="Progress starts with day one" body="Add a habit and your first week builds here." action="Go to Today" onAction={() => goTo('today')} />
        </>
      ) : (
        <>
          {header}
          <RangeControl value={range} onChange={setRange} />
          <p className="sr-only" role="status" aria-live="polite">{liveSummary(stats, stats.rate === null)}</p>
          <m.div variants={stackParent(reduced)} initial="hidden" animate="show">
            <Hero s={stats} onlyWeekly={onlyWeekly} item={item} />
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Tile item={item} label="Best streak" value={stats.bestStreak} note={stats.bestStreak === 1 ? 'day' : 'days'} />
              <Tile item={item} label="Habits completed" value={stats.completed} note={`of ${stats.eligible} scored`} />
              <Tile item={item} label="Perfect days" value={stats.perfectDays} note="every habit done" />
              <Tile item={item} label="Weekly goals" value={stats.weekly.total ? `${stats.weekly.hit}/${stats.weekly.total}` : '—'} note={stats.weekly.total ? 'full weeks hit' : 'no full weeks yet'} />
            </div>
            <m.div variants={item} className="mt-6 space-y-6">
              <Heatmap data={data} today={today} />
              <HabitBars rows={bars} rangeLabel={rangeLong(range)} onOpen={onOpenHabit} />
              {insight && <InsightCard insight={insight} />}
              {recap.complete && recap.daysWithScore > 0 && <RecapCard week={recap} reward={data.settings.reward} />}
            </m.div>
          </m.div>
        </>
      )}
    </Screen>
  )
}
