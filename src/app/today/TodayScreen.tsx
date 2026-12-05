import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { DayCompleteSweep } from '../../components/DayCompleteSweep'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../icons'
import { ScreenHeader } from '../../components/ScreenHeader'
import { doneLabel, headerProgress } from '../dayProgress'
import { useToast } from '../../components/Toast'
import { useNow, useWakeLock } from '../../hooks/useNow'
import { haptic } from '../../lib/haptics'
import { addDays, fromKey, toKey } from '../../domain/dates'
import { accessOf, blockOfHour, bestStreak, buildDay, makeCtx, shieldsLeft, timerSeconds } from '../../domain/today'
import { daySlide, spring } from '../../motion/tokens'
import { useStore, type Store } from '../../state/store'
import type { Habit } from '../../domain/types'
import type { Side } from '../../components/SwipeRow'
import type { TabId } from '../../components/Nav'
import { Screen, Greeting, forceSkeleton } from '../Screens'
import { TodaySkeleton } from '../../components/Skeleton'
import { Carousel, SeasonCard, TodayCard, activeSeason } from './Cards'
import { InsightCard } from '../progress/InsightCard'
import { TodayChallengeCard, todayChallenge } from '../challenges/TodayChallengeCard'
import { useInsight } from '../progress/useInsight'
import { DayList } from './DayList'
import type { RowApi } from './HabitRow'
import { LiveStrip } from './LiveStrip'
import { MonthSheet } from './MonthSheet'
import { NextUpCard, pickNextUp } from './NextUp'

const relative = (key: string, today: string) =>
  key === today ? 'Today' : key === addDays(today, -1) ? 'Yesterday' : key === addDays(today, 1) ? 'Tomorrow' : fromKey(key).toLocaleDateString('en-US', { weekday: 'long' })

export function TodayScreen({ store, goTo, onCreate, onEdit, showTestTools = false, onTestTools, onOpenChallenge }: { store: Store; goTo: (t: TabId) => void; onCreate: () => void; onEdit: (id: string) => void; showTestTools?: boolean; onTestTools?: () => void; onOpenChallenge?: (id: string) => void }) {
  const { data, timer } = useStore(store)
  const settings = data.settings
  const toast = useToast()
  const reduced = useReducedMotion()
  const minute = useNow(30_000)
  const today = toKey(new Date(minute))
  const [date, setDate] = useState(today)
  const [dir, setDir] = useState<1 | -1>(1)
  const [monthOpen, setMonthOpen] = useState(false)
  const [openRow, setOpenRow] = useState<{ id: string; side: Side } | null>(null)

  // When midnight passes while viewing today, follow it.
  const prevToday = useRef(today)
  useEffect(() => {
    if (prevToday.current !== today) { setDate((d) => (d === prevToday.current ? today : d)); prevToday.current = today }
  }, [today])

  const running = !!timer
  const nowMs = useNow(1000, running)
  useWakeLock(running)
  useEffect(() => {
    if (!timer) return
    const finished = store.tickTimer(nowMs)
    if (finished) { toast({ message: `${finished.name} complete` }); haptic(settings.haptics, 'success') }
  }, [nowMs, timer, store, toast, settings.haptics])

  const ctx = useMemo(() => makeCtx(data), [data])
  const view = useMemo(() => buildDay(data, date, today, ctx), [data, date, today, ctx])
  const access = accessOf(date, today)
  const isToday = date === today
  const yesterday = addDays(today, -1)
  const yOpen = useMemo(() => (isToday ? buildDay(data, yesterday, today, ctx).rows.filter((r) => r.state === 'open').length : 0), [isToday, data, yesterday, today, ctx])
  const season = activeSeason(data.seasons, date)
  const insight = useInsight(data, today)
  const challengeNow = useMemo(() => todayChallenge(data, today), [data, today])
  const nextUp = isToday && access === 'editable' && !view.paused ? pickNextUp(view.rows, timer?.habitId) : undefined
  const listView = useMemo(() => (nextUp ? { ...view, rows: view.rows.filter((r) => r.habit.id !== nextUp.habit.id) } : view), [view, nextUp])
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

  const go = (key: string) => { setDir(key > date ? 1 : -1); setDate(key); setOpenRow(null) }

  const api: RowApi = {
    toggle: (h) => { store.toggleDone(h, date); haptic(settings.haptics, 'tick') },
    setCount: (h, v) => { store.setCount(h, date, v); haptic(settings.haptics, v === h.goal ? 'success' : 'tick') },
    toggleItem: (h, id) => { store.toggleItem(h, date, id); haptic(settings.haptics, 'tick') },
    start: (h) => { store.startTimer(h, date, Date.now()); haptic(settings.haptics, 'tick') },
    pause: () => { store.pauseTimer(Date.now()); haptic(settings.haptics, 'tick') },
    finishTimer: (h) => { store.finishTimer(h, date, Date.now()); toast({ message: `${h.name} complete` }); haptic(settings.haptics, 'success') },
    resetTimer: (h) => {
      const before = ctx.log(h.id, date)?.seconds ?? 0
      store.resetTimerLog(h, date)
      toast({ message: `${h.name} reset`, action: { label: 'Undo', onClick: () => store.addMinutes(h, date, before / 60) } })
    },
    skip: (h, on) => {
      store.setSkipped(h, date, on)
      if (on) toast({ message: `Skipped ${h.name}`, action: { label: 'Undo', onClick: () => store.setSkipped(h, date, false) } })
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

  const pieces = date === today ? { label: 'Today' } : { label: relative(date, today) }
  const hasHabits = data.habits.some((h) => !h.archivedAt)

  return (
    <Screen id="today">
      {showTestTools && onTestTools && <div className="flex justify-end pt-2"><button type="button" onClick={onTestTools} className="min-h-12 shrink-0 rounded-full bg-tint px-3 text-xs font-semibold text-muted">Test data</button></div>}
      <ScreenHeader onTitle={() => setMonthOpen(true)} eyebrow={<Greeting name={settings.name} onAvatar={() => goTo('you')} />}
        title={fromKey(date).toLocaleDateString('en-US', { weekday: 'long' })}
        subline={`${isToday ? '' : `${pieces.label} · `}${fromKey(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })} · ${doneLabel(view, access === 'future')}`}
        progress={headerProgress(view, access === 'future')}
        action={
          <div className="-mr-3 flex items-center">
            {!isToday && <button onClick={() => go(today)} className="mr-1 min-h-12 px-2 text-sm font-semibold text-accent">Today</button>}
            <button onClick={() => go(addDays(date, -1))} aria-label="Previous day" className="grid size-12 place-items-center text-muted"><Icon name="chevronLeft" /></button>
            <button onClick={() => go(addDays(date, 1))} aria-label="Next day" className="grid size-12 place-items-center text-muted"><Icon name="chevronRight" /></button>
          </div>
        } />

      {forceSkeleton() ? <TodaySkeleton /> : !hasHabits ? (
        <EmptyState title="Start with one habit" body="Habits you add appear here, grouped by time of day." action="Create habit" onAction={onCreate} />
      ) : (
        <>
          <Carousel>
            {[
              <TodayCard key="t" view={view} label={isToday ? 'Today' : relative(date, today)} streak={bestStreak(view.rows)} isToday={isToday} isFuture={access === 'future'} />,
              season ? <SeasonCard key="s" season={season} on={date} /> : null,
              isToday && challengeNow && onOpenChallenge ? <TodayChallengeCard key="c" challenge={challengeNow} data={data} today={today} onOpen={onOpenChallenge} /> : null,
              isToday && insight ? <InsightCard key="i" insight={insight} fill /> : null,
            ]}
          </Carousel>

          {nextUp && <NextUpCard row={nextUp} api={api} />}

          <AnimatePresence>
            {isToday && yOpen > 0 && (
              <m.button key="yesterday" type="button" onClick={() => go(yesterday)} layout="position"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: spring.soft }} exit={{ opacity: 0, transition: { duration: 0.15 } }}
                className="mt-4 flex min-h-12 items-center gap-2 rounded-full bg-tint px-4 text-[15px] font-medium">
                Yesterday, {yOpen} open<Icon name="chevronRight" size={18} />
              </m.button>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {timerHabit && timer && (
              <div className="mt-4"><LiveStrip key="live" habit={timerHabit} seconds={timerSeconds(ctx.log(timerHabit.id, timer.date), timer, timerHabit.id, timer.date, nowMs)}
                onPause={api.pause} onAdd={() => store.addMinutes(timerHabit, timer.date, 5)} onFinish={() => { store.finishTimer(timerHabit, timer.date, Date.now()); toast({ message: `${timerHabit.name} complete` }); haptic(settings.haptics, 'success') }} /></div>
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
                  <DayList view={listView} fullCount={view.rows.length} date={date} today={today} access={access} nowBlock={blockOfHour(new Date(minute).getHours())} nowMs={nowMs}
                    timer={timer} data={data} api={api} shieldsLeft={shieldsLeft(data, date)} openRow={openRow} setOpenRow={setOpenRow} />
                )}
              </m.div>
            </AnimatePresence>
          </div>
          {/* Room for the floating Add button, so it never covers the last row. */}
          <div aria-hidden="true" className="h-28" />
        </>
      )}

      <MonthSheet open={monthOpen} onClose={() => setMonthOpen(false)} selected={date} today={today} data={data} onPick={go} />
      <DayCompleteSweep fire={sweep} />
    </Screen>
  )
}
