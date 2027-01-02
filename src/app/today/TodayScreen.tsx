import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { DayCompleteSweep } from '../../components/DayCompleteSweep'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../icons'
import { ScreenHeader } from '../../components/ScreenHeader'
import { doneLabel, headerProgress } from '../dayProgress'
import { useToast } from '../../components/Toast'
import { useNow } from '../../hooks/useNow'
import { playSound } from '../../lib/sound'
import { haptic } from '../../lib/haptics'
import { showIntentionOn } from '../../lib/firstRun'
import { autoplayedOn, markAutoplayed } from '../../lib/carouselMemory'
import { dayPart } from '../../domain/dayPart'
import { badgeHighlight, chooseCards, daysIntoWeek, recapHighlight, spotlightHighlight, yesterdayHighlight, type BadgeHighlight, type CardId } from '../../domain/highlights'
import { addDays, fromKey, toKey } from '../../domain/dates'
import { accessOf, bestStreak, buildDay, makeCtx, shieldsLeft, MAX_DAYS_BACK } from '../../domain/today'
import { daySlide, spring } from '../../motion/tokens'
import { useStore, type Store } from '../../state/store'
import type { Habit } from '../../domain/types'
import type { TabId } from '../../components/Nav'
import { Screen, Greeting, forceSkeleton } from '../Screens'
import { useAccount } from '../../lib/account'
import { setYouTarget } from '../../lib/youTarget'
import { TodaySkeleton } from '../../components/Skeleton'
import { Carousel, SeasonCard, activeSeason } from './Cards'
import { InsightCard } from '../progress/InsightCard'
import { NextBadgeCard, RecapSummaryCard, ReflectCard, SpotlightCard, YesterdayCard } from './HighlightCards'
import type { HighlightKind } from './HighlightSheet'
import { useReflect } from '../reflect/useReflect'
import { dayPromptId, reflectionFor, weekPromptId } from '../../domain/reflectMoments'
import { TodayChallengeCard, todayChallenge } from '../challenges/TodayChallengeCard'
import { useInsight } from '../progress/useInsight'
import { DayList } from './DayList'
import { ClimbCard } from './ClimbCard'
import { displayLevel } from '../../domain/level'
import { habitPausedOn } from '../../domain/schedule'

const HighlightSheet = lazy(() => import('./HighlightSheet').then((m) => ({ default: m.HighlightSheet })))
const PerfectDay = lazy(() => import('../rewards/PerfectDay'))
const QuoteSlot = lazy(() => import('./QuoteLine').then((m) => ({ default: m.QuoteSlot })))
import type { RowApi } from './HabitRow'
import { TimerBar } from './TimerBar'
import { MonthSheet } from './MonthSheet'
import { hourLabel } from './HabitRow'

const relative = (key: string, today: string) =>
  key === today ? 'Today' : key === addDays(today, -1) ? 'Yesterday' : key === addDays(today, 1) ? 'Tomorrow' : fromKey(key).toLocaleDateString('en-US', { weekday: 'long' })

const Glance = lazy(() => import('./Glance').then((m) => ({ default: m.Glance })))
const PlanCard = lazy(() => import('./PlanCard').then((m) => ({ default: m.PlanCard })))
const NextUp = lazy(() => import('./NextUp').then((m) => ({ default: m.NextUp })))
const RitualSheet = lazy(() => import('../christian/RitualSheet'))

export function TodayScreen({ store, goTo, onCreate, onEdit, showTestTools = false, onTestTools, onOpenChallenge, onCompletion, completionDelayMs = 1500, onOpenPaused }: { store: Store; goTo: (t: TabId) => void; onCreate: () => void; onEdit: (id: string) => void; showTestTools?: boolean; onTestTools?: () => void; onOpenChallenge?: (id: string) => void; onCompletion?: () => void; completionDelayMs?: number; onOpenPaused?: () => void }) {
  const { data, timer } = useStore(store)
  const settings = data.settings
  const toast = useToast()
  const reduced = useReducedMotion()
  const minute = useNow(30_000)
  const today = toKey(new Date(minute))
  const [date, setDate] = useState(today)
  const [dir, setDir] = useState<1 | -1>(1)
  const [monthOpen, setMonthOpen] = useState(false)

  // When midnight passes while viewing today, follow it.
  const prevToday = useRef(today)
  useEffect(() => {
    if (prevToday.current !== today) { setDate((d) => (d === prevToday.current ? today : d)); prevToday.current = today }
  }, [today])

  const ctx = useMemo(() => makeCtx(data), [data])
  const view = useMemo(() => buildDay(data, date, today, ctx), [data, date, today, ctx])
  const access = accessOf(date, today)
  const isToday = date === today
  const yesterday = addDays(today, -1)
  // One yesterday view feeds both the "Yesterday, N open" row and the Yesterday card.
  const yView = useMemo(() => (isToday ? buildDay(data, yesterday, today, ctx) : null), [isToday, data, yesterday, today, ctx])
  const yOpen = yView ? yView.rows.filter((r) => r.state === 'open').length : 0
  const yesterdayHl = useMemo(() => (yView ? yesterdayHighlight(data, today, ctx, yView) : null), [yView, data, today, ctx])
  const recapHl = useMemo(() => (isToday ? recapHighlight(data, today, ctx) : null), [isToday, data, today, ctx])
  const recapDays = useMemo(() => (recapHl ? Array.from({ length: 7 }, (_, i) => { const d = buildDay(data, addDays(recapHl.week.from, i), today, ctx); return d.total ? d.done / d.total : 0 }) : []), [recapHl, data, today, ctx])
  const part = useMemo(() => dayPart(new Date().getHours()), [today]) // eslint-disable-line react-hooks/exhaustive-deps
  const [autoplayFresh] = useState(() => autoplayedOn() !== today)
  const [sheet, setSheet] = useState<{ kind: HighlightKind; open: boolean } | null>(null)
  const reflect = useReflect(store, data.reflections)
  const level = useMemo(() => displayLevel(data), [data])
  // Every habit paused one by one (the global Pause is view.paused).
  const active = data.habits.filter((h) => !h.archivedAt)
  const allPaused = !view.paused && active.length > 0 && active.every((h) => habitPausedOn(h, date))
  const season = activeSeason(data.seasons, date)
  const insight = useInsight(data, today)
  const challengeNow = useMemo(() => todayChallenge(data, today), [data, today])
  const timerHabit = timer ? data.habits.find((h) => h.id === timer.habitId) : undefined

  // Day complete: the goal line sweeps gold once (not in Quiet reward style).
  const account = useAccount()
  const complete = isToday && view.total > 0 && view.done === view.total
  const prev = useRef({ date, complete })
  const [perfect, setPerfect] = useState(false)
  // Undoing, or moving to another day, takes the picture away at once.
  useEffect(() => { if (!complete) setPerfect(false) }, [complete])
  const [sweep, setSweep] = useState(0)
  useEffect(() => {
    if (prev.current.date === date && !prev.current.complete && complete) {
      if (settings.reward !== 'quiet') { setSweep((n) => n + 1); setPerfect(true) }
      haptic(settings.haptics, 'success')
    }
    prev.current = { date, complete }
  }, [date, complete, settings.reward, settings.haptics])

  const doneToday = useMemo(() => buildDay(data, today, today, ctx).done, [data, today, ctx])
  // A completion just happened (the count of done habits went up): tell the shell after a short pause, so nothing covers the
  // Undo toast. Undoing, or leaving Today, cancels it. Opening the app with habits already done does not count.
  const prevDone = useRef(doneToday)
  const onCompletionRef = useRef(onCompletion)
  onCompletionRef.current = onCompletion
  useEffect(() => {
    const increased = doneToday > prevDone.current
    prevDone.current = doneToday
    if (!increased) return
    const t = setTimeout(() => onCompletionRef.current?.(), completionDelayMs)
    return () => clearTimeout(t)
  }, [doneToday, completionDelayMs])
  const intention = settings.intention?.trim() ?? ''
  // The quote shows every day. The person's own intention joins it, underneath, on one day in three.
  const showIntention = isToday && !!intention && showIntentionOn(today)

  const go = (key: string) => { setDir(key > date ? 1 : -1); setDate(key); haptic(settings.haptics, 'tick') }

  // Past-day tint (spec 5.2): the page's top wash gradient turns a soft gold while viewing an earlier day.
  // The gradient lives on `body` globally, so this is a data attribute on the root rather than local CSS.
  useEffect(() => {
    if (isToday) delete document.documentElement.dataset.pastDay
    else document.documentElement.dataset.pastDay = ''
    return () => { delete document.documentElement.dataset.pastDay }
  }, [isToday])

  const [ritual, setRitual] = useState<{ habit: Habit; date: string } | null>(null)
  /** A ritual habit that is not yet done opens its screen; finishing there ticks it. */
  const openRitual = (h: Habit) => { if (!h.ritual || ctx.log(h.id, date)?.done) return false; setRitual({ habit: h, date }); return true }
  const finishRitual = () => {
    if (!ritual) return
    const { habit, date: on } = ritual
    if (!ctx.log(habit.id, on)?.done) {
      store.toggleDone(habit, on)
      haptic(settings.haptics, 'success')
      toast({ message: `${habit.name} done` })
    }
    setRitual(null)
  }

  const apiImpl: RowApi = {
    open: (h) => setRitual({ habit: h, date }),
    toggle: (h) => {
      if (openRitual(h)) return
      const before = store.snapshotLog(h, date)
      const on = store.toggleDone(h, date)
      haptic(settings.haptics, 'tick')
      if (on) playSound(settings.sound, 'complete')
      if (on) toast({ message: `${h.name} done`, action: { label: 'Undo', onClick: () => store.restoreLog(h, date, before) } })
    },
    complete: (h) => {
      if (openRitual(h)) return
      const before = store.snapshotLog(h, date)
      store.completeHabit(h, date, Date.now())
      haptic(settings.haptics, 'success')
      playSound(settings.sound, 'complete')
      toast({ message: `${h.name} done`, action: { label: 'Undo', onClick: () => store.restoreLog(h, date, before) } })
    },
    snooze: (h, hour) => {
      const before = store.snapshotLog(h, date)
      store.setSnooze(h, date, hour)
      haptic(settings.haptics, 'tick')
      toast({ message: `Snoozed to ${hourLabel(hour)}`, action: { label: 'Undo', onClick: () => store.restoreLog(h, date, before) } })
    },
    setCount: (h, v) => { store.setCount(h, date, v); haptic(settings.haptics, v === h.goal ? 'success' : 'tick'); if (v === h.goal) playSound(settings.sound, 'complete') },
    toggleItem: (h, id) => { store.toggleItem(h, date, id); haptic(settings.haptics, 'tick') },
    start: (h) => { store.startTimer(h, date, Date.now()); haptic(settings.haptics, 'tick') },
    pause: () => { store.pauseTimer(Date.now()); haptic(settings.haptics, 'tick') },
    finishTimer: (h) => { store.finishTimer(h, date, Date.now()); toast({ message: `${h.name} complete` }); haptic(settings.haptics, 'success'); playSound(settings.sound, 'complete') },
    resetTimer: (h) => {
      const before = ctx.log(h.id, date)?.seconds ?? 0
      store.resetTimerLog(h, date)
      toast({ message: `${h.name} reset`, action: { label: 'Undo', onClick: () => store.addMinutes(h, date, before / 60) } })
    },
    skip: (h, on) => {
      const before = store.snapshotLog(h, date)
      store.setSkipped(h, date, on)
      if (on) toast({ message: `Skipped ${h.name}`, action: { label: 'Undo', onClick: () => store.restoreLog(h, date, before) } })
    },
    shield: (h, on) => {
      if (!store.setShield(h, date, on)) { toast({ message: 'No shields left this month' }); return }
      if (on) {
        const left = shieldsLeft(store.getSnapshot().data, date)
        toast({ message: `Shield used on ${h.name}. ${left} left`, action: { label: 'Undo', onClick: () => store.setShield(h, date, false) } })
      }
    },
    edit: (h: Habit) => onEdit(h.id),
    tick: () => haptic(settings.haptics, 'tick'),
  }

  // Rows receive one stable object, so memoised rows only re-render when their own data changes.
  const apiRef = useRef(apiImpl)
  apiRef.current = apiImpl
  const api = useMemo<RowApi>(() => ({
    toggle: (h) => apiRef.current.toggle(h), complete: (h) => apiRef.current.complete(h), snooze: (h, hr) => apiRef.current.snooze(h, hr),
    setCount: (h, v) => apiRef.current.setCount(h, v), toggleItem: (h, id) => apiRef.current.toggleItem(h, id), start: (h) => apiRef.current.start(h),
    pause: () => apiRef.current.pause(), finishTimer: (h) => apiRef.current.finishTimer(h), resetTimer: (h) => apiRef.current.resetTimer(h),
    open: (h) => apiRef.current.open(h), skip: (h, on) => apiRef.current.skip(h, on), shield: (h, on) => apiRef.current.shield(h, on), edit: (h) => apiRef.current.edit(h), tick: () => apiRef.current.tick(),
  }), [])

  const pieces = date === today ? { label: 'Today' } : { label: relative(date, today) }
  const todayView = useMemo(() => buildDay(data, today, today, ctx), [data, today, ctx])

  // The badge check is the heavy one (about 20 ms on a big account), so it runs after taps settle, not on them.
  const [badgeHl, setBadgeHl] = useState<BadgeHighlight | null>(null)
  useEffect(() => {
    if (!isToday) { setBadgeHl(null); return }
    const id = setTimeout(() => setBadgeHl(badgeHighlight(data, today, ctx, todayView)), 400)
    return () => clearTimeout(id)
  }, [isToday, data, today, ctx, todayView])
  const spotlightHl = useMemo(() => (isToday ? spotlightHighlight(data, today, ctx) : null), [isToday, data, today, ctx])
  const hasHabits = data.habits.some((h) => !h.archivedAt)
  // The evening question: due in the evening, on today, until it has an answer. Its words load on demand, so they stay out of first load.
  const dayId = dayPromptId(today)
  const reflectDue = isToday && part === 'evening' && hasHabits && !reflectionFor(data.reflections, today, dayId)
  const [reflectTitle, setReflectTitle] = useState<{ id: string; title: string } | null>(null)
  useEffect(() => {
    if (!reflectDue) return
    let live = true
    void import('../../domain/reflectPrompts').then((m) => { if (live) setReflectTitle({ id: dayId, title: m.promptTitle(dayId) }) })
    return () => { live = false }
  }, [reflectDue, dayId])

  // Cards after Today, ranked by time of day and week day, capped so the strip stays a glance.
  const extras: Record<CardId, ReactNode> = {
    season: season ? <SeasonCard key="s" season={season} on={date} /> : null,
    challenge: isToday && challengeNow && onOpenChallenge ? <TodayChallengeCard key="c" challenge={challengeNow} data={data} today={today} onOpen={onOpenChallenge} /> : null,
    insight: isToday && insight ? <InsightCard key="i" insight={insight} fill /> : null,
    yesterday: yesterdayHl ? <YesterdayCard key="y" h={yesterdayHl} onOpen={() => setSheet({ kind: 'yesterday', open: true })} /> : null,
    recap: recapHl ? <RecapSummaryCard key="r" r={recapHl} days={recapDays} onOpen={() => setSheet({ kind: 'recap', open: true })} /> : null,
    badge: isToday && badgeHl ? <NextBadgeCard key="b" b={badgeHl} onOpen={() => setSheet({ kind: 'badge', open: true })} /> : null,
    reflect: reflectDue && reflectTitle?.id === dayId ? <ReflectCard key="f" title={reflectTitle.title} onOpen={() => reflect.ask(today, dayId)} /> : null,
    spotlight: spotlightHl ? <SpotlightCard key="p" s={spotlightHl} habit={data.habits.find((h) => h.id === spotlightHl.id)} onOpen={() => setSheet({ kind: 'spotlight', open: true })} /> : null,
  }
  const ids = (Object.keys(extras) as CardId[]).filter((id) => extras[id])
  const orderedCards = isToday ? chooseCards(ids, { part, weekDay: daysIntoWeek(data, today) }).map((id) => extras[id]) : [extras.season]

  return (
    <Screen id="today">
      {showTestTools && onTestTools && <div className="flex justify-end pt-2"><button type="button" onClick={onTestTools} className="min-h-12 shrink-0 rounded-full bg-tint px-3 text-xs font-semibold text-muted">Test data</button></div>}
      <ScreenHeader onTitle={() => setMonthOpen(true)} eyebrow={<Greeting name={settings.name} remaining={todayView.rows.filter((r) => r.state === 'open').length} total={todayView.total} hour={new Date(minute).getHours()}
          email={account?.email} photo={account?.photo} settings={settings}
          onChange={(patch) => void store.updateSettings(patch)}
          onReminders={() => { setYouTarget('reminders'); goTo('you') }}
          onOpen={(page) => { setYouTarget(page); goTo('you') }} />}
        title={fromKey(date).toLocaleDateString('en-US', { weekday: 'long' })}
        subline={`${isToday ? '' : `${pieces.label} · `}${fromKey(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}${access === 'editable' && !isToday ? ' · Editing' : ''} · ${doneLabel(view, access === 'future')}`}
        progress={headerProgress(view, access === 'future')}
        action={
          <div className="-mr-3 flex items-center">
            <button onClick={() => go(addDays(date, -1))} disabled={date <= addDays(today, -MAX_DAYS_BACK)}
              aria-label={`Previous day${date <= addDays(today, -MAX_DAYS_BACK) ? ', earlier days unavailable' : `, ${relative(addDays(date, -1), today)}`}`}
              className="grid size-12 place-items-center text-muted disabled:opacity-35"><Icon name="chevronLeft" /></button>
            <button onClick={() => go(addDays(date, 1))} disabled={isToday}
              aria-label={isToday ? 'Next day, not available yet' : `Next day, ${relative(addDays(date, 1), today)}`}
              className="grid size-12 place-items-center text-muted disabled:opacity-35"><Icon name="chevronRight" /></button>
          </div>
        } />

      {isToday && <Suspense fallback={<div className="mt-3 min-h-12" />}><QuoteSlot still={settings.reward === 'quiet' || !!reduced} faith={!!settings.faithQuotes} /></Suspense>}

      {!isToday && (
        <button type="button" onClick={() => go(today)} className="mt-2 flex min-h-12 items-center rounded-full bg-tint px-4 text-[13px] font-semibold">
          Back to today
        </button>
      )}

      {showIntention && <p data-testid="intention" className="serif mt-3 text-[17px] leading-6 text-muted">{intention}</p>}
      {perfect && <Suspense fallback={null}><PerfectDay onDone={() => setPerfect(false)} /></Suspense>}

      {isToday && !forceSkeleton() && <Suspense fallback={null}><NextUp tasks={data.tasks ?? []} /></Suspense>}

      {forceSkeleton() ? <TodaySkeleton /> : !hasHabits ? (
        <>
          <EmptyState title="Start with one habit" body="Habits you add appear here, grouped by time of day." action="Create habit" onAction={onCreate} />
          {isToday && <Suspense fallback={<div className="mt-4 min-h-[76px]" />}><Glance tasks={data.tasks ?? []} today={today} showLeague={settings.reward !== 'quiet'} /></Suspense>}
          {isToday && <Suspense fallback={null}><PlanCard store={store} today={today} /></Suspense>}
        </>
      ) : (
        <>
          <Carousel heroComplete={complete} autoplay={{ max: 3, allowed: isToday && settings.reward !== 'quiet' && autoplayFresh, onStart: () => markAutoplayed(today) }}>
            {[
              <ClimbCard key="t" level={level} allPaused={allPaused} view={view} label={isToday ? 'Today' : relative(date, today)} streak={bestStreak(view.rows)} isToday={isToday} isFuture={access === 'future'} hour={new Date(minute).getHours()} />,
              ...orderedCards,
            ]}
          </Carousel>

          {isToday && <Suspense fallback={<div className="mt-4 min-h-[76px]" />}><Glance tasks={data.tasks ?? []} today={today} showLeague={settings.reward !== 'quiet'} /></Suspense>}

          <AnimatePresence>
            {isToday && yOpen > 0 && (
              <m.button key="yesterday" type="button" onClick={() => go(yesterday)} layout="position"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: spring.soft }} exit={{ opacity: 0, transition: { duration: 0.15 } }}
                className="mt-4 flex min-h-12 items-center gap-2 rounded-full bg-tint px-4 text-[15px] font-medium">
                Yesterday, {yOpen} open<Icon name="chevronRight" size={18} />
              </m.button>
            )}
          </AnimatePresence>

          {access !== 'editable' && (
            <p className="mt-4 text-sm text-muted">{access === 'future' ? 'This day is still ahead. You can look, not log.' : 'This day is more than 7 days back, so it can’t be changed.'}</p>
          )}

          <div className="relative mt-2">
            <AnimatePresence mode="popLayout" custom={dir} initial={false}>
              <m.div key={date} custom={dir} variants={daySlide(reduced)} initial="enter" animate="center" exit="exit">
                {view.paused ? (
                  <p className="mt-6 rounded-card bg-tint p-5 text-muted">Pause is on. Nothing is due today, and your streaks keep their place.</p>
                ) : allPaused ? (
                  <EmptyState title="Welcome back" body="All your habits are paused. Resume the ones you’re ready for." action={onOpenPaused ? 'See paused habits' : 'Add habit'} onAction={onOpenPaused ?? onCreate} />
                ) : view.rows.length === 0 ? (
                  <EmptyState title="A free day" body="Nothing is scheduled. Enjoy the space, or add a habit." action="Add habit" onAction={onCreate} />
                ) : (
                  <DayList view={view} date={date} today={today} access={access} nowHour={new Date(minute).getHours()}
                    timer={timer} api={api} shieldsLeft={shieldsLeft(data, date)} tourAnchor={isToday && access === 'editable'} />
                )}
              </m.div>
            </AnimatePresence>
          </div>
          {isToday && <Suspense fallback={null}><PlanCard store={store} today={today} /></Suspense>}
          {/* Room for the floating Add button, so it never covers the last row. */}
          <div aria-hidden="true" className="h-28" />
        </>
      )}

      <AnimatePresence>
        {timerHabit && timer && (
          <TimerBar key="timer" habit={timerHabit} timer={timer} log={ctx.log(timerHabit.id, timer.date)}
            onPause={api.pause} onAdd={() => store.addMinutes(timerHabit, timer.date, 5)}
            onFinish={() => api.finishTimer(timerHabit)}
            onTick={(t) => store.tickTimer(t)}
            onAutoComplete={(h) => { toast({ message: `${h.name} complete` }); haptic(settings.haptics, 'success'); playSound(settings.sound, 'timer') }} />
        )}
      </AnimatePresence>

      {sheet && (
        <Suspense fallback={null}>
          <HighlightSheet open={sheet.open} kind={sheet.kind} yesterday={yesterdayHl} recap={recapHl} badge={badgeHl} spotlight={spotlightHl} onOpenHabits={() => goTo('habits')}
            onClose={() => setSheet((s) => (s ? { ...s, open: false } : s))} onOpenDay={go} onOpenProgress={() => goTo('progress')}
            onReflect={recapHl ? () => reflect.ask(recapHl.week.to, weekPromptId(recapHl.week.from)) : undefined}
            reflected={!!recapHl && !!reflectionFor(data.reflections, recapHl.week.to, weekPromptId(recapHl.week.from))} />
        </Suspense>
      )}
      {reflect.sheet}
      {ritual && <Suspense fallback={null}><RitualSheet kind={ritual.habit.ritual!} date={ritual.date} store={store} onDone={finishRitual} onClose={() => setRitual(null)} /></Suspense>}
      <MonthSheet open={monthOpen} onClose={() => setMonthOpen(false)} selected={date} today={today} data={data} onPick={go} />
      <DayCompleteSweep fire={sweep} />
    </Screen>
  )
}
