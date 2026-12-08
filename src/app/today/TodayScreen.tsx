import { useEffect, useMemo, useRef, useState } from 'react'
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
import { dismissHint, hintPending, showIntentionOn } from '../../lib/firstRun'
import { addDays, fromKey, toKey } from '../../domain/dates'
import { accessOf, bestStreak, buildDay, makeCtx, shieldsLeft, MAX_DAYS_BACK } from '../../domain/today'
import { daySlide, spring } from '../../motion/tokens'
import { useStore, type Store } from '../../state/store'
import type { Habit } from '../../domain/types'
import type { TabId } from '../../components/Nav'
import { Screen, Greeting, forceSkeleton } from '../Screens'
import { isDark } from '../../lib/theme'
import { TodaySkeleton } from '../../components/Skeleton'
import { Carousel, SeasonCard, TodayCard, activeSeason } from './Cards'
import { InsightCard } from '../progress/InsightCard'
import { TodayChallengeCard, todayChallenge } from '../challenges/TodayChallengeCard'
import { useInsight } from '../progress/useInsight'
import { DayList } from './DayList'
import type { RowApi } from './HabitRow'
import { TimerBar } from './TimerBar'
import { MonthSheet } from './MonthSheet'
import { hourLabel } from './HabitRow'

const relative = (key: string, today: string) =>
  key === today ? 'Today' : key === addDays(today, -1) ? 'Yesterday' : key === addDays(today, 1) ? 'Tomorrow' : fromKey(key).toLocaleDateString('en-US', { weekday: 'long' })

/** The relative chip under the date (spec 5.2): Today / Yesterday / Tomorrow, otherwise "Fri · 27 Nov". */
const chipLabel = (key: string, today: string) => {
  const r = relative(key, today)
  if (r === 'Today' || r === 'Yesterday' || r === 'Tomorrow') return r
  const d = fromKey(key)
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} · ${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' })}`
}

export function TodayScreen({ store, goTo, onCreate, onEdit, showTestTools = false, onTestTools, onOpenChallenge, onCompletion, completionDelayMs = 1500 }: { store: Store; goTo: (t: TabId) => void; onCreate: () => void; onEdit: (id: string) => void; showTestTools?: boolean; onTestTools?: () => void; onOpenChallenge?: (id: string) => void; onCompletion?: () => void; completionDelayMs?: number }) {
  const { data, timer } = useStore(store)
  const settings = data.settings
  const toast = useToast()
  const reduced = useReducedMotion()
  const minute = useNow(30_000)
  const today = toKey(new Date(minute))
  const [date, setDate] = useState(today)
  const [dir, setDir] = useState<1 | -1>(1)
  const [monthOpen, setMonthOpen] = useState(false)
  /** The first-run hint: pending only after setup finished on this device, gone at the first completion or a tap. */
  const [hint, setHint] = useState(hintPending)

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
  const yOpen = useMemo(() => (isToday ? buildDay(data, yesterday, today, ctx).rows.filter((r) => r.state === 'open').length : 0), [isToday, data, yesterday, today, ctx])
  const season = activeSeason(data.seasons, date)
  const insight = useInsight(data, today)
  const challengeNow = useMemo(() => todayChallenge(data, today), [data, today])
  const timerHabit = timer ? data.habits.find((h) => h.id === timer.habitId) : undefined

  // Day complete: the goal line sweeps gold once (not in Quiet reward style).
  const complete = isToday && view.total > 0 && view.done === view.total
  const prev = useRef({ date, complete })
  const [sweep, setSweep] = useState(0)
  useEffect(() => {
    if (prev.current.date === date && !prev.current.complete && complete) {
      if (settings.reward !== 'quiet') setSweep((n) => n + 1)
      haptic(settings.haptics, 'success')
    }
    prev.current = { date, complete }
  }, [date, complete, settings.reward, settings.haptics])

  const doneToday = useMemo(() => buildDay(data, today, today, ctx).done, [data, today, ctx])
  useEffect(() => { if (hint && doneToday > 0) { dismissHint(); setHint(false) } }, [hint, doneToday])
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
  const closeHint = () => { dismissHint(); setHint(false) }
  const intention = settings.intention?.trim() ?? ''

  const go = (key: string) => { setDir(key > date ? 1 : -1); setDate(key); haptic(settings.haptics, 'tick') }

  // Past-day tint (spec 5.2): the page's top wash gradient turns a soft gold while viewing an earlier day.
  // The gradient lives on `body` globally, so this is a data attribute on the root rather than local CSS.
  useEffect(() => {
    if (isToday) delete document.documentElement.dataset.pastDay
    else document.documentElement.dataset.pastDay = ''
    return () => { delete document.documentElement.dataset.pastDay }
  }, [isToday])

  const apiImpl: RowApi = {
    toggle: (h) => {
      const before = store.snapshotLog(h, date)
      const on = store.toggleDone(h, date)
      haptic(settings.haptics, 'tick')
      if (on) playSound(settings.sound, 'complete')
      if (on) toast({ message: `${h.name} done`, action: { label: 'Undo', onClick: () => store.restoreLog(h, date, before) } })
    },
    complete: (h) => {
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
    skip: (h, on) => apiRef.current.skip(h, on), shield: (h, on) => apiRef.current.shield(h, on), edit: (h) => apiRef.current.edit(h), tick: () => apiRef.current.tick(),
  }), [])

  const pieces = date === today ? { label: 'Today' } : { label: relative(date, today) }
  const todayView = useMemo(() => buildDay(data, today, today, ctx), [data, today, ctx])
  const hasHabits = data.habits.some((h) => !h.archivedAt)

  return (
    <Screen id="today">
      {showTestTools && onTestTools && <div className="flex justify-end pt-2"><button type="button" onClick={onTestTools} className="min-h-12 shrink-0 rounded-full bg-tint px-3 text-xs font-semibold text-muted">Test data</button></div>}
      <ScreenHeader onTitle={() => setMonthOpen(true)} eyebrow={<Greeting name={settings.name} remaining={todayView.rows.filter((r) => r.state === 'open').length} total={todayView.total} hour={new Date(minute).getHours()}
          dark={isDark(settings.theme)} onToggleTheme={() => void store.updateSettings({ theme: isDark(settings.theme) ? 'light' : 'dark' })} onSettings={() => goTo('you')} />}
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

      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={() => setMonthOpen(true)} aria-haspopup="dialog" aria-label="Choose a day"
          className="flex min-h-8 items-center gap-1 rounded-full bg-tint px-2.5 py-0.5 text-xs font-semibold text-accent-text">
          {chipLabel(date, today)} <Icon name="chevronDown" size={14} />
        </button>
        {!isToday && (
          <button type="button" onClick={() => go(today)} className="flex min-h-8 items-center rounded-full bg-tint px-2.5 py-0.5 text-xs font-medium">
            Back to today
          </button>
        )}
      </div>

      {isToday && intention && showIntentionOn(today) && <p data-testid="intention" className="serif mt-3 text-[17px] leading-6 text-muted">{intention}</p>}

      {forceSkeleton() ? <TodaySkeleton /> : !hasHabits ? (
        <EmptyState title="Start with one habit" body="Habits you add appear here, grouped by time of day." action="Create habit" onAction={onCreate} />
      ) : (
        <>
          <Carousel heroComplete={complete}>
            {[
              <TodayCard key="t" view={view} label={isToday ? 'Today' : relative(date, today)} streak={bestStreak(view.rows)} isToday={isToday} isFuture={access === 'future'} hour={new Date(minute).getHours()} />,
              season ? <SeasonCard key="s" season={season} on={date} /> : null,
              isToday && challengeNow && onOpenChallenge ? <TodayChallengeCard key="c" challenge={challengeNow} data={data} today={today} onOpen={onOpenChallenge} /> : null,
              isToday && insight ? <InsightCard key="i" insight={insight} fill /> : null,
            ]}
          </Carousel>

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
                ) : view.rows.length === 0 ? (
                  <EmptyState title="A free day" body="Nothing is scheduled. Enjoy the space, or add a habit." action="Add habit" onAction={onCreate} />
                ) : (
                  <DayList view={view} date={date} today={today} access={access} nowHour={new Date(minute).getHours()}
                    timer={timer} api={api} shieldsLeft={shieldsLeft(data, date)} hint={hint && isToday && access === 'editable'} onHint={closeHint} />
                )}
              </m.div>
            </AnimatePresence>
          </div>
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

      <MonthSheet open={monthOpen} onClose={() => setMonthOpen(false)} selected={date} today={today} data={data} onPick={go} />
      <DayCompleteSweep fire={sweep} />
    </Screen>
  )
}
