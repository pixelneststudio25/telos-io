import { addDays, weekStartKey } from './dates'
import { longestStreak } from './insights'
import { lastCompletedWeekStart, perfectDays, rangeBounds, weeklyRollup } from './progress'
import type { Ctx } from './schedule'
import { makeCtx } from './today'
import type { Data, DateKey } from './types'

/**
 * Badges are derived on every render from data that already exists. Nothing is stored, so a backup restore,
 * an archived habit or a backfilled day can never leave a badge out of step with the truth.
 * Ceremony, sound and storage arrive in Pass 9.
 */
export type BadgeId = 'first-perfect-day' | 'first-perfect-week' | 'streak-7' | 'streak-30' | 'streak-100' | 'first-season' | 'first-challenge'

/** Fixed order. The "next" badge is always the first one not yet earned. */
export const BADGE_ORDER: BadgeId[] = ['first-perfect-day', 'first-perfect-week', 'streak-7', 'streak-30', 'streak-100', 'first-season', 'first-challenge']

export interface EarnedBadge { id: BadgeId; /** The day it was earned, when the data can say. Streak badges have no single day. */ on?: DateKey }
export interface Badges { earned: EarnedBadge[]; next: BadgeId | null }

const STREAKS: { id: BadgeId; days: number }[] = [{ id: 'streak-7', days: 7 }, { id: 'streak-30', days: 30 }, { id: 'streak-100', days: 100 }]

/** The first finished week where every scored habit-day was done, over at least 4 scored days (same bar as the insight). */
function firstPerfectWeek(data: Data, today: DateKey, ctx: Ctx): DateKey | undefined {
  const weekStart = data.settings.weekStart
  const last = lastCompletedWeekStart(today, weekStart)
  for (let w = weekStartKey(rangeBounds('all', data, today).from, weekStart); w <= last; w = addDays(w, 7)) {
    const r = weeklyRollup(data, w, today, ctx)
    if (r.complete && r.rate === 100 && r.daysWithScore >= 4) return r.to
  }
  return undefined
}

/** How far along the numbered badges are. Only streaks have a number; the rest are simply done or not. */
export function badgeProgress(data: Data, today: DateKey, ctx: Ctx = makeCtx(data)): Partial<Record<BadgeId, { have: number; need: number }>> {
  const best = data.habits.reduce((n, h) => Math.max(n, longestStreak(h, ctx, today)), 0)
  return Object.fromEntries(STREAKS.map((s) => [s.id, { have: Math.min(best, s.days), need: s.days }]))
}

export function derivedBadges(data: Data, today: DateKey, ctx: Ctx = makeCtx(data)): Badges {
  const found = new Map<BadgeId, DateKey | null>()
  const perfect = perfectDays(data, rangeBounds('all', data, today), today, ctx)
  if (perfect.length) found.set('first-perfect-day', perfect[0])
  const week = firstPerfectWeek(data, today, ctx)
  if (week) found.set('first-perfect-week', week)
  // Records stand even for habits that were archived later, so every habit counts.
  const best = data.habits.reduce((n, h) => Math.max(n, longestStreak(h, ctx, today)), 0)
  for (const s of STREAKS) if (best >= s.days) found.set(s.id, null)
  const season = data.seasons.filter((s) => s.endsAt < today && s.endsAt >= (data.settings.historyFrom ?? '')).sort((a, b) => a.endsAt.localeCompare(b.endsAt))[0]
  if (season) found.set('first-season', season.endsAt)
  const done = data.challenges.filter((c) => c.completedAt).sort((a, b) => (a.completedAt as string).localeCompare(b.completedAt as string))[0]
  if (done) found.set('first-challenge', done.completedAt as DateKey)
  const earned = BADGE_ORDER.filter((id) => found.has(id)).map((id): EarnedBadge => { const on = found.get(id); return on ? { id, on } : { id } })
  return { earned, next: BADGE_ORDER.find((id) => !found.has(id)) ?? null }
}
