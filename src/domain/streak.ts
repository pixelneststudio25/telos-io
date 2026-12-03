import { addDays, weekStartKey } from './dates'
import { isDone, isScheduled, weekProgress, type Ctx } from './schedule'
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
  for (let i = 0; i < 60; i++) {
    if (addDays(start, 6) < h.createdAt) break
    const met = weekProgress(h, ctx, start, weekStart).done >= h.weeklyTarget
    if (met) n++
    else if (start !== current) break
    start = addDays(start, -7)
  }
  return n
}
