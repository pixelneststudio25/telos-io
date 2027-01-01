import { useBackLayer } from '../../lib/backstack'
import { m, useReducedMotion } from 'motion/react'
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { Icon, type IconName } from '../../icons'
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
import type { Store } from '../../state/store'
import { ChallengeDetail } from '../challenges/ChallengeDetail'
import { ChallengeHistory } from '../challenges/ChallengeHistory'
import { ChallengeSection } from '../challenges/ChallengeSection'
import { StartChallengeSheet, prefillFrom, type StartPrefill } from '../challenges/StartChallengeSheet'
import { heroSentence, highlightsRow, honestCopy, liveSummary, rangeLong } from './copy'
import { HabitBars } from './HabitBars'
import { badgeProgress, derivedBadges } from '../../domain/badges'
import { BadgesCard } from './BadgesCard'
import { LevelCard } from './LevelCard'
import { Heatmap } from './Heatmap'
import { InsightCard } from './InsightCard'
import { RecapCard } from './RecapCard'
import { YearCard } from './YearCard'
import { useInsight } from './useInsight'
import { RangeControl } from './RangeControl'
import { SectionChips } from './SectionChips'

const HighlightsPage = lazy(() => import('./HighlightsPage').then((m) => ({ default: m.HighlightsPage })))

const TONE = { gold: 'bg-[color-mix(in_srgb,var(--gold)_20%,var(--surface))] text-gold', teal: 'bg-[color-mix(in_srgb,var(--progress)_18%,var(--surface))] text-progress' }

function Tile({ label, value, note, item, icon, tone }: { icon: IconName; tone: keyof typeof TONE; label: string; value: number | string; note: string; item: ReturnType<typeof riseItem> }) {
  return (
    <m.div variants={item} className="rounded-card bg-surface p-4 shadow-[0_3px_0_var(--line)]" data-testid="progress-tile">
      <span aria-hidden="true" className={`mb-3 grid size-10 place-items-center rounded-full ${TONE[tone]}`}><Icon name={icon} size={20} /></span>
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
      ) : s.rate === 0 ? (
        <div data-testid="progress-rate">
          <h2 className="serif mt-2 text-[34px] leading-[38px]">{s.range === 'week' ? 'A fresh week to climb' : 'A fresh stretch to climb'}</h2>
          <p className="mt-2 max-w-[32ch] text-[17px] leading-6 text-muted">{s.completed} of {s.eligible} done so far. One small tick gets you moving.</p>
        </div>
      ) : (
        <div data-testid="progress-rate">
          <p className="serif mt-1 flex items-baseline text-[96px] leading-[104px] tracking-[-0.02em]">
            <DigitRoll value={s.rate as number} /><span className="ml-1 text-[40px] leading-[48px] text-muted" aria-hidden="true">%</span>
          </p>
          <p className="mt-1 max-w-[30ch] text-[17px] leading-6 text-muted">{heroSentence(s.rate as number)}</p>
          <div className="mt-5 w-28"><GoalLine value={(s.rate as number) / 100} complete={s.rate === 100} sweep={false} thick fill="var(--progress)" label="Consistency" /></div>
        </div>
      )}
    </m.section>
  )
}

type Page = { kind: 'list' } | { kind: 'challenge'; id: string } | { kind: 'history' } | { kind: 'highlights' }

const GratitudeHistory = lazy(() => import('../christian/GratitudeHistory').then((m) => ({ default: m.GratitudeHistory })))

export function ProgressScreen({ goTo, progress, todayLabel, data, today, onOpenHabit, store, openChallengeId, onOpenedChallenge }: {
  goTo: (t: TabId) => void; progress?: HeaderProgress; todayLabel?: string; data: Data; today: DateKey
  /** Opens a habit's detail. Used by the per-habit bars. */
  onOpenHabit?: (habitId: string) => void
  /** Needed for Challenges. Without it the Challenges block and its screens are left out. */
  store?: Store
  /** Open this challenge's detail on arrival (from the Today card). */
  openChallengeId?: string | null
  onOpenedChallenge?: () => void
}) {
  const reduced = useReducedMotion()
  const [range, setRange] = useState<RangeKey>('week')
  const stats = useMemo(() => rangeStats(data, range, today), [data, range, today])
  const bars = useMemo(() => perHabitConsistency(data, range, today), [data, range, today])
  const insight = useInsight(data, today)
  const recap = useMemo(() => weeklyRollup(data, lastCompletedWeekStart(today, data.settings.weekStart), today), [data, today])
  const [page, setPage] = useState<Page>(() => openChallengeId ? { kind: 'challenge', id: openChallengeId } : { kind: 'list' })
  const [starting, setStarting] = useState<{ prefill: StartPrefill | null } | null>(null)
  useEffect(() => { if (openChallengeId) onOpenedChallenge?.() }, [openChallengeId, onOpenedChallenge])
  useBackLayer(page.kind !== 'list', () => setPage({ kind: 'list' }))
  const selected = page.kind === 'challenge' ? data.challenges.find((c) => c.id === page.id) : undefined
  useEffect(() => { if (page.kind === 'challenge' && !selected) setPage({ kind: 'list' }) }, [page, selected])
  // A new page starts at the top, like a pushed screen.
  useEffect(() => { (document.getElementById('scroller') as HTMLElement | null)?.scrollTo?.(0, 0) }, [page])
  const badges = useMemo(() => derivedBadges(data, today), [data, today])
  const badgeDays = useMemo(() => badgeProgress(data, today), [data, today])
  const item = riseItem(reduced)
  const header = <ScreenHeader title="Progress" subline={todayLabel ?? 'Your weeks, at a glance'} progress={progress} />
  const hasHabits = data.habits.length > 0
  const onlyWeekly = hasHabits && data.habits.every((h) => !!h.weeklyTarget)

  const pushed = (key: string, child: React.ReactNode) => (
    <m.div key={key} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 22 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: reduced ? 0.15 : 0.28 }}>{child}</m.div>
  )

  if (store && page.kind === 'challenge' && selected) {
    return (
      <Screen id="progress">
        {pushed(`challenge-${selected.id}`, <ChallengeDetail challenge={selected} data={data} store={store} today={today} onBack={() => setPage({ kind: 'list' })} onStartAgain={(c) => setStarting({ prefill: prefillFrom(c) })} />)}
        <StartChallengeSheet open={!!starting} onClose={() => setStarting(null)} store={store} data={data} today={today} prefill={starting?.prefill} onStarted={(c) => setPage({ kind: 'challenge', id: c.id })} />
      </Screen>
    )
  }
  if (store && page.kind === 'history') {
    return <Screen id="progress">{pushed('history', <ChallengeHistory data={data} today={today} onBack={() => setPage({ kind: 'list' })} onOpen={(id) => setPage({ kind: 'challenge', id })} />)}</Screen>
  }

  if (store && page.kind === 'highlights') {
    return <Screen id="progress">{pushed('highlights', <Suspense fallback={null}><HighlightsPage data={data} today={today} store={store} goTo={goTo} onBack={() => setPage({ kind: 'list' })} /></Suspense>)}</Screen>
  }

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
          <SectionChips onHighlights={store ? () => setPage({ kind: 'highlights' }) : undefined} />
          <div id="progress-overview" className="scroll-mt-10"><RangeControl value={range} onChange={setRange} /></div>
          {store && (
            <button type="button" data-testid="highlights-row" onClick={() => setPage({ kind: 'highlights' })} className="mt-4 flex min-h-14 w-full items-center justify-between gap-3 rounded-card bg-tint px-4 py-3 text-left">
              <span className="min-w-0"><span className="block text-[16px] font-semibold">{highlightsRow.title}</span><span className="block text-sm text-muted">{highlightsRow.note}</span></span>
              <span aria-hidden="true" className="text-muted"><Icon name="chevronRight" size={18} /></span>
            </button>
          )}
          <p className="sr-only" role="status" aria-live="polite">{liveSummary(stats, stats.rate === null)}</p>
          <m.div variants={stackParent(reduced)} initial="hidden" animate="show">
            <Hero s={stats} onlyWeekly={onlyWeekly} item={item} />
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Tile item={item} icon="flame" tone="gold" label="Best streak" value={stats.bestStreak} note={stats.bestStreak === 1 ? 'day' : 'days'} />
              <Tile item={item} icon="check" tone="teal" label="Habits completed" value={stats.completed} note={`of ${stats.eligible} scored`} />
              <Tile item={item} icon="star" tone="gold" label="Perfect days" value={stats.perfectDays} note="every habit done" />
              <Tile item={item} icon="target" tone="teal" label="Weekly goals" value={stats.weekly.total ? `${stats.weekly.hit}/${stats.weekly.total}` : '—'} note={stats.weekly.total ? 'full weeks hit' : 'no full weeks yet'} />
            </div>
            <m.div variants={item} className="mt-6 space-y-6">
              <div id="progress-challenges" className="scroll-mt-10">{store && <ChallengeSection data={data} today={today} onOpen={(id) => setPage({ kind: 'challenge', id })} onStart={(prefill) => setStarting({ prefill: prefill ?? null })} onHistory={() => setPage({ kind: 'history' })} />}</div>
              <Heatmap data={data} today={today} />
              <HabitBars today={today} rows={bars} rangeLabel={rangeLong(range)} onOpen={onOpenHabit} />
              {insight && <InsightCard insight={insight} />}
              {recap.complete && recap.daysWithScore > 0 && <RecapCard week={recap} reward={data.settings.reward} />}
              <LevelCard data={data} />
              <div id="progress-badges" className="scroll-mt-10"><BadgesCard badges={badges} progress={badgeDays} userName={data.settings.name.trim() || undefined} /></div>
              <div id="progress-year" className="scroll-mt-10"><YearCard data={data} today={today} /></div>
              <Suspense fallback={null}><GratitudeHistory reflections={data.reflections} /></Suspense>
            </m.div>
          </m.div>
        </>
      )}
      {store && <StartChallengeSheet open={!!starting} onClose={() => setStarting(null)} store={store} data={data} today={today} prefill={starting?.prefill} onStarted={(c) => setPage({ kind: 'challenge', id: c.id })} />}
    </Screen>
  )
}
