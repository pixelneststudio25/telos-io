import { useEffect } from 'react'
import { m, useReducedMotion } from 'motion/react'
import { Icon } from '../../icons'
import { useNow, useWakeLock } from '../../hooks/useNow'
import { clock, timerSeconds } from '../../domain/today'
import type { Habit, Log, TimerState } from '../../domain/types'

/** How far the Add button and toasts rise while the bar is showing, so nothing overlaps it. */
const LIFT = '72px'

/**
 * The pinned timer bar. Fixed above the tab bar whenever a timer runs. It owns the one-second tick, so the rest of
 * the screen does not re-render every second. Time comes from a start timestamp, so it is right after the app was
 * backgrounded; a countdown that already ran out while away finishes the moment the app is visible again.
 * It is centred with left/right and auto margins, not a transform, because the entrance animation uses transform.
 */
export function TimerBar({ habit, timer, log, onPause, onAdd, onFinish, onTick, onAutoComplete }: {
  habit: Habit; timer: TimerState; log: Log | undefined
  onPause: () => void; onAdd: () => void
  /** Only stopwatches have a Finish. Ending a countdown early is Pause. */
  onFinish: () => void
  /** Called every second with the current time. Returns the habit when a countdown just reached zero (the store has finished it). */
  onTick: (nowMs: number) => Habit | null
  onAutoComplete: (h: Habit) => void
}) {
  const reduced = useReducedMotion()
  const now = useNow(1000)
  useWakeLock(true)
  const seconds = timerSeconds(log, timer, habit.id, timer.date, now)
  const stopwatch = habit.timerMode === 'stopwatch'
  const left = Math.max(0, habit.minutes * 60 - seconds)
  const shown = stopwatch ? clock(seconds) : clock(left)
  const label = stopwatch ? 'elapsed' : 'left'

  useEffect(() => {
    document.documentElement.style.setProperty('--lift', LIFT)
    return () => { document.documentElement.style.removeProperty('--lift') }
  }, [])
  useEffect(() => {
    const finished = onTick(now)
    if (finished) onAutoComplete(finished)
  }, [now]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <m.section aria-label={`${habit.name} is running`}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: reduced ? { duration: 0.15 } : { duration: 0.32, ease: [0.2, 0.8, 0.2, 1] } }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, transition: { duration: 0.2 } }}
      className="fixed inset-x-5 bottom-[calc(var(--bottom-space)+12px)] z-30 mx-auto flex max-w-[440px] items-center gap-2 rounded-[20px] bg-ink py-2.5 pl-[18px] pr-2.5 text-on-ink shadow-[0_18px_40px_-12px_rgb(15_27_51/0.55)]">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs opacity-70"><span className="live-dot size-1.5 rounded-full bg-current" aria-hidden="true" />Running</p>
        <p className="truncate font-medium"><span>{habit.name}</span><span aria-hidden="true"> · </span>
          <span role="timer" aria-label={`${shown} ${label}`} className="tabular-nums">{shown} {label}</span></p>
      </div>
      <button type="button" onClick={onAdd} aria-label="Add five minutes" className="h-10 shrink-0 rounded-full px-3 text-sm font-medium ring-1 ring-[color-mix(in_srgb,var(--on-ink)_30%,transparent)]">+5</button>
      <button type="button" onClick={onPause} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-on-ink px-4 text-sm font-semibold text-ink"><Icon name="pause" size={16} />Pause</button>
      {stopwatch && <button type="button" onClick={onFinish} className="h-10 shrink-0 rounded-full bg-on-ink px-4 text-sm font-semibold text-ink">Finish</button>}
    </m.section>
  )
}
