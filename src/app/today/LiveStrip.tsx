import { m, useReducedMotion } from 'motion/react'
import { GoalLine } from '../../components/GoalLine'
import { Icon } from '../../icons'
import { spring } from '../../motion/tokens'
import { clock } from '../../domain/today'
import type { Habit } from '../../domain/types'
import { habitIcon } from './HabitRow'

/** Pinned above Now while a timer runs. Time is read from a start timestamp, so it is right after the app was closed. */
export function LiveStrip({ habit, seconds, onPause, onAdd, onFinish }: { habit: Habit; seconds: number; onPause: () => void; onAdd: () => void; onFinish: () => void }) {
  const reduced = useReducedMotion()
  const target = habit.minutes * 60
  const left = Math.max(0, target - seconds)
  const displayed = habit.timerMode === 'stopwatch' ? seconds : left
  const timeLabel = habit.timerMode === 'stopwatch' ? `${clock(seconds)} elapsed` : `${clock(left)} left`
  return (
    <m.section aria-label={`${habit.name} is running`} layout="position"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1, transition: spring.soft }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, transition: { duration: 0.2 } }}
      className="sticky top-[calc(var(--safe-t)+56px)] z-10 mb-3 rounded-card bg-ink p-4 text-on-ink shadow-[var(--shadow-float)]">
      <div className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-[12px] bg-[color-mix(in_srgb,var(--on-ink)_14%,transparent)]" aria-hidden="true"><Icon name={habitIcon(habit.icon)} size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">{habit.name}</p>
          <p className="flex items-center gap-1.5 text-xs opacity-70"><span className="live-dot size-1.5 rounded-full bg-current" aria-hidden="true" />Running</p>
        </div>
        <p className="serif text-[34px] leading-none tabular-nums" role="timer" aria-label={timeLabel}>{clock(displayed)}</p>
      </div>
      <GoalLine value={seconds / target} thick sweep={false} className="mt-3" label="Session progress"
        track="color-mix(in srgb, var(--on-ink) 20%, transparent)" fill="var(--on-ink)" />
      <div className="mt-3 flex gap-2">
        <button onClick={onPause} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-control bg-on-ink font-semibold text-ink active:scale-[0.98]"><Icon name="pause" size={18} />Pause</button>
        {habit.timerMode === 'stopwatch' && <button onClick={onFinish} className="h-11 rounded-control px-4 font-semibold text-on-ink ring-1 ring-[color-mix(in_srgb,var(--on-ink)_30%,transparent)] active:scale-[0.98]">Done</button>}
        <button onClick={onAdd} className="h-11 rounded-control px-4 font-medium text-on-ink ring-1 ring-[color-mix(in_srgb,var(--on-ink)_30%,transparent)] active:scale-[0.98]">+5 min</button>
      </div>
    </m.section>
  )
}
