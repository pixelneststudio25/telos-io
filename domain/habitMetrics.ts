import { addDays, weekStartKey } from './dates'
import { isDone, isScheduled, type Ctx } from './schedule'
import { currentStreak, weeklyStreak } from './streak'
import type { Data, DateKey, Habit } from './types'

export type HeatState = 'done' | 'missed' | 'open' | 'rest' | 'skipped' | 'shielded' | 'paused' | 'unscheduled' | 'future'

export function habitContext(data: Data): Ctx {
  const pause = data.settings.pause
  return {
    log: (habitId, date) => data.logs.find((log) => log.habitId === habitId && log.date === date),
    shielded: (habitId, date) => data.shields.some((shield) => shield.habitId === habitId && shield.date === date),
    paused: (date) => !!pause && date >= pause.from && (!pause.to || date <= pause.to),
  }
}

function effectiveEnd(habit: Habit, today: DateKey): DateKey {
  const archiveEnd = habit.archivedAt ? addDays(habit.archivedAt, -1) : today
  return [today, archiveEnd, habit.endsAt ?? today].sort()[0]
}

export interface HabitMetrics {
  currentStreak: number
  weeklyStreak: number
  completed: number
  eligible: number
  completionRate: number | null
  unit: 'days' | 'weeks'
}

/** Shared detail metrics; uses the same schedule/completion truth as Today and streak calculations. */
export function getHabitMetrics(habit: Habit, data: Data, today: DateKey): HabitMetrics {
  const ctx = habitContext(data)
  const end = effectiveEnd(habit, today)
  const weekStart = data.settings.weekStart
  const streakAsOf = end
  const streak = currentStreak(habit, ctx, streakAsOf, weekStart)
  if (habit.weeklyTarget) {
    let eligible = 0
    let completed = 0
    const currentWeek = weekStartKey(end, weekStart)
    let start = weekStartKey(habit.createdAt, weekStart)
    for (let i = 0; i < 520 && start <= end; i++, start = addDays(start, 7)) {
      if (start === weekStartKey(habit.createdAt, weekStart) && habit.createdAt > start) continue // Do not score a partial first week.
      if (start >= currentWeek || addDays(start, 6) > end) continue // Incomplete current/final weeks are not failed weeks.
      const dates: DateKey[] = Array.from({ length: 7 }, (_, index) => addDays(start, index))
        .filter((key) => isScheduled(habit, key, ctx))
      if (!dates.length) continue
      eligible++
      const done = dates.filter((key) => isDone(habit, ctx.log(habit.id, key), key)).length
      const adjustedTarget = Math.min(habit.weeklyTarget ?? 1, dates.length)
      if (done >= adjustedTarget) completed++
    }
    return { currentStreak: streak, weeklyStreak: weeklyStreak(habit, ctx, streakAsOf, weekStart), completed, eligible, completionRate: eligible >= 2 ? Math.round(completed / eligible * 100) : null, unit: 'weeks' }
  }

  let eligible = 0
  let completed = 0
  for (let key = habit.createdAt; key <= end; key = addDays(key, 1)) {
    if (!isScheduled(habit, key, ctx)) continue
    eligible++
    if (isDone(habit, ctx.log(habit.id, key), key)) completed++
  }
  return { currentStreak: streak, weeklyStreak: 0, completed, eligible, completionRate: eligible >= 3 ? Math.round(completed / eligible * 100) : null, unit: 'days' }
}

export interface HeatDay { date: DateKey; state: HeatState; label: string }

/** Last 84 local calendar days, newest date last. Future dates are never shown as performance. */
export function getHabitHeatmap(habit: Habit, data: Data, today: DateKey): HeatDay[] {
  const ctx = habitContext(data)
  const scheduleCtx: Ctx = { ...ctx, paused: () => false }
  const weekStart = data.settings.weekStart
  const start = addDays(weekStartKey(today, weekStart), -77)
  const end = addDays(start, 83)
  const days: HeatDay[] = []
  const weeklyState = new Map<DateKey, HeatState>()
  if (habit.weeklyTarget) {
    for (let week = weekStartKey(start, weekStart); week <= end; week = addDays(week, 7)) {
      const keys = Array.from({ length: 7 }, (_, index) => addDays(week, index))
        .filter((key) => key >= habit.createdAt && (!habit.endsAt || key <= habit.endsAt) && (!habit.archivedAt || key < habit.archivedAt) && isScheduled(habit, key, scheduleCtx))
      const activeKeys = keys.filter((key) => !ctx.paused(key))
      const completedKeys = activeKeys.filter((key) => isDone(habit, ctx.log(habit.id, key), key))
      const adjustedTarget = Math.min(habit.weeklyTarget, activeKeys.length)
      const targetReached = adjustedTarget > 0 && completedKeys.length >= adjustedTarget ? completedKeys[adjustedTarget - 1] : undefined
      const missKey = [...activeKeys].filter((key) => key <= today).at(-1)
      for (const key of keys) {
        if (key > today) continue
        const log = ctx.log(habit.id, key)
        if (ctx.paused(key)) weeklyState.set(key, 'paused')
        else if (isDone(habit, log, key)) weeklyState.set(key, 'done')
        else if (log?.skipped) weeklyState.set(key, 'skipped')
        else if (ctx.shielded(habit.id, key)) weeklyState.set(key, 'shielded')
        else if (targetReached && key > targetReached) weeklyState.set(key, 'rest')
        else if (addDays(week, 6) <= today && (!habit.endsAt || addDays(week, 6) <= habit.endsAt) && (!habit.archivedAt || addDays(week, 6) < habit.archivedAt) && adjustedTarget > 0 && !targetReached && key === missKey) weeklyState.set(key, 'missed')
        else weeklyState.set(key, 'open')
      }
    }
  }
  for (let key = start; key <= end; key = addDays(key, 1)) {
    const outsideRange = key < habit.createdAt || (habit.endsAt ? key > habit.endsAt : false) || (habit.archivedAt ? key >= habit.archivedAt : false)
    let state: HeatState = 'unscheduled'
    if (key > today) state = 'future'
    else if (outsideRange || !isScheduled(habit, key, scheduleCtx)) state = 'unscheduled'
    else if (ctx.paused(key)) state = 'paused'
    else if (habit.weeklyTarget) state = weeklyState.get(key) ?? 'open'
    else {
      const log = ctx.log(habit.id, key)
      if (isDone(habit, log, key)) state = 'done'
      else if (log?.skipped) state = 'skipped'
      else if (ctx.shielded(habit.id, key)) state = 'shielded'
      else if (key === today) state = 'open'
      else state = 'missed'
    }
    const pretty = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${key}T12:00:00`))
    const description = state === 'done' ? 'completed' : state === 'missed' ? 'scheduled, not completed' : state === 'open' ? (habit.weeklyTarget ? 'available toward this week’s target' : 'scheduled, not completed yet') : state === 'rest' ? 'weekly target already met' : state === 'future' ? 'upcoming, not counted' : state
    days.push({ date: key, state, label: `${pretty}: ${description}` })
  }
  return days
}

export function scheduleLabel(habit: Habit): string {
  if (habit.weeklyTarget) return `${habit.weeklyTarget} times a week`
  if (habit.type === 'checklist' && habit.daysMode === 'derived') return 'On checklist days'
  const days = habit.days
  if (days.length === 7) return 'Every day'
  if (days.length === 5 && [1, 2, 3, 4, 5].every((day) => days.includes(day))) return 'Weekdays'
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends'
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return days.slice().sort((a, b) => a - b).map((day) => labels[day]).join(' · ') || 'No days selected'
}

export function typeLabel(habit: Habit): string {
  if (habit.type === 'done') return 'Done'
  if (habit.type === 'count') return `Count · ${habit.goal}`
  if (habit.type === 'timer') return `Timer · ${habit.minutes} min`
  return `Checklist · ${habit.items.filter((item) => !item.archivedAt).length} items`
}

export function seasonDayCount(start: DateKey, end: DateKey): number {
  const a = new Date(`${start}T12:00:00`).getTime()
  const b = new Date(`${end}T12:00:00`).getTime()
  return Math.max(1, Math.round((b - a) / 86400000) + 1)
}

export function seasonDayLabel(start: DateKey, end: DateKey, today: DateKey): string {
  if (today < start) {
    const days = Math.max(0, Math.round((new Date(`${start}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000))
    return days === 0 ? 'Starts today' : `Starts in ${days} ${days === 1 ? 'day' : 'days'}`
  }
  if (today > end) return 'Completed'
  const day = Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${start}T12:00:00`).getTime()) / 86400000) + 1
  return `Day ${day} of ${seasonDayCount(start, end)}`
}

export function seasonProgress(seasonId: string, data: Data, today: DateKey) {
  const season = data.seasons.find((item) => item.id === seasonId)
  if (!season) return { done: 0, scheduled: 0, percent: 0 }
  const ctx = habitContext(data)
  const end = today < season.endsAt ? today : season.endsAt
  let scheduled = 0
  let done = 0
  for (const habit of data.habits.filter((item) => item.seasonId === seasonId)) {
    for (let key = season.startsAt > habit.createdAt ? season.startsAt : habit.createdAt; key <= end; key = addDays(key, 1)) {
      if (!isScheduled(habit, key, ctx)) continue
      scheduled++
      if (isDone(habit, ctx.log(habit.id, key), key)) done++
    }
  }
  return { done, scheduled, percent: scheduled ? Math.round(done / scheduled * 100) : 0 }
}
