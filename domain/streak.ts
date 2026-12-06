import { addDays, weekStartKey } from './dates'
import { isDone, isScheduled, type Ctx } from './schedule'
import type { DateKey, Habit } from './types'

const LOOKBACK = 400

/**
 * Daily streak. Skipped, shielded and paused days never break it. Misses inside a week are forgiven
 * when that week's misses stay within the habit's allowed misses. Today never counts as a miss.
 */
export function currentStreak(h: Habit, ctx: Ctx, today: DateKey, weekStart: 0 | 1 = 1): number {
  if (!h.trackStreak || h.weeklyTarget) return 0
  type Entry = { key: DateKey; status: 'done' | 'miss' | 'neutral' }
  const entries: Entry[] = []
  const missesByWeek = new Map<DateKey, number>()
  for (let i = 0; i < LOOKBACK; i++) {
    const key = addDays(today, -i)
    if (key < h.createdAt) break
    if (!isScheduled(h, key, ctx)) continue
    const log = ctx.log(h.id, key)
    let status: Entry['status']
    if (isDone(h, log, key)) status = 'done'
    else if (log?.skipped || ctx.shielded(h.id, key) || key === today) status = 'neutral'
    else status = 'miss'
    if (status === 'miss') {
      const w = weekStartKey(key, weekStart)
      missesByWeek.set(w, (missesByWeek.get(w) ?? 0) + 1)
    }
    entries.push({ key, status })
  }
  let n = 0
  for (const e of entries) {
    if (e.status === 'done') n++
    else if (e.status === 'miss') {
      if ((missesByWeek.get(weekStartKey(e.key, weekStart)) ?? 0) > h.allowedMisses) break
    }
  }
  return n
}

/** Weekly-target habits count consecutive weeks that met the target. The current week never breaks it. */
export function weeklyStreak(h: Habit, ctx: Ctx, today: DateKey, weekStart: 0 | 1 = 1): number {
  if (!h.weeklyTarget) return 0
  let n = 0
  let start = weekStartKey(today, weekStart)
  const current = start
  const habitEnd = h.archivedAt ? addDays(h.archivedAt, -1) : h.endsAt
  for (let i = 0; i < 60; i++) {
    // A week in which the habit did not yet exist is not a valid streak unit.
    if (start < h.createdAt) break
    // A final partial week is not treated as a missed (or earned) weekly unit.
    if (habitEnd && start === weekStartKey(habitEnd, weekStart) && habitEnd < addDays(start, 6)) {
      start = addDays(start, -7)
      continue
    }
    const eligible = Array.from({ length: 7 }, (_, index) => addDays(start, index)).filter((key) => isScheduled(h, key, ctx))
    // A fully paused/unscheduled week is neutral; a partial Pause scales the target to the eligible days.
    if (!eligible.length) { start = addDays(start, -7); continue }
    const done = eligible.filter((key) => isDone(h, ctx.log(h.id, key), key)).length
    const target = Math.min(h.weeklyTarget, eligible.length)
    const met = done >= target
    if (met) n++
    else if (start !== current) break // The current week may still reach its target.
    start = addDays(start, -7)
  }
  return n
}
