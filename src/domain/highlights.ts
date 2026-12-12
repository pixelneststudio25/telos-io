import { derivedBadges, type BadgeId } from './badges'
import { addDays, fromKey, weekStartKey } from './dates'
import type { DayPart } from './dayPart'
import { habitWindow, lastCompletedWeekStart, weeklyRollup, type WeekRollup } from './progress'
import type { Ctx } from './schedule'
import { bestStreak, buildDay, makeCtx, type DayView } from './today'
import type { Data, DateKey } from './types'

/**
 * The extra cards in the Today carousel (WS12). All of them are derived from data that already exists: nothing is
 * stored, so a restore, a backfilled day or an archived habit can never leave a card out of step with the truth.
 * Wording is kind: a habit "could use a nudge", never "weakest".
 */

/** Today is pinned first; the rest are ranked and cut so the strip never grows past this many cards in all. */
export const MAX_CARDS = 5
/** Room kept for a future card (leagues) without ever letting the strip run long. */
export const HARD_CAP = 6
/** The Week recap is offered for the first days of the new week only. */
export const RECAP_DAYS = 3

export type CardId = 'season' | 'challenge' | 'insight' | 'yesterday' | 'recap' | 'badge'

export interface HabitLine { id: string; name: string }

/* ---------- Yesterday ---------- */

export interface YesterdayHighlight {
  date: DateKey
  done: number
  total: number
  doneHabits: HabitLine[]
  /** Scheduled yesterday and still not done. */
  notDone: HabitLine[]
  /** The done habit on the longest daily run (2 days or more), if any. */
  strongest: (HabitLine & { streak: number }) | null
}

/**
 * Null when nothing was scheduled yesterday (or habits were resting), so a brand-new account never sees an empty card.
 * Today already builds yesterday's day for its "Yesterday, N open" link, so that view can be passed in instead of built twice.
 */
export function yesterdayHighlight(data: Data, today: DateKey, ctx: Ctx = makeCtx(data), view?: DayView): YesterdayHighlight | null {
  const date = addDays(today, -1)
  const v = view ?? buildDay(data, date, today, ctx)
  if (v.paused || v.total === 0) return null
  const line = (r: { habit: { id: string; name: string } }): HabitLine => ({ id: r.habit.id, name: r.habit.name })
  const done = v.rows.filter((r) => r.state === 'done')
  const strongest = done
    .filter((r) => r.streakUnit === 'day' && r.streak >= 2)
    .reduce<typeof done[number] | null>((best, r) => (!best || r.streak > best.streak ? r : best), null)
  return {
    date, done: v.done, total: v.total,
    doneHabits: done.map(line),
    notDone: v.rows.filter((r) => r.state === 'open').map(line),
    strongest: strongest ? { ...line(strongest), streak: strongest.streak } : null,
  }
}

/* ---------- Week recap ---------- */

export interface HabitWeek extends HabitLine { done: number; eligible: number }
export interface RecapHighlight {
  week: WeekRollup
  best: HabitLine | null
  /** A habit that had a lighter week. Only ever offered gently, and never the best one. */
  nudge: HabitWeek | null
  /** Every daily habit that was scored that week, for the detail sheet. */
  habits: HabitWeek[]
}

/** How many days into the current week it is (0 on its first day). */
export const daysIntoWeek = (data: Data, today: DateKey): number =>
  Math.round((fromKey(today).getTime() - fromKey(weekStartKey(today, data.settings.weekStart)).getTime()) / 86_400_000)

/** A habit counts as "lighter" below this share of its scored days. Matches the "steady week" bar in the recap wording. */
const NUDGE_BELOW = 0.7

/**
 * The week that just ended, offered during its first three days. Hidden until that week has enough scored days
 * to say anything honest (the same bar as the Progress recap), so a first week never shows a made-up summary.
 */
export function recapHighlight(data: Data, today: DateKey, ctx: Ctx = makeCtx(data)): RecapHighlight | null {
  if (daysIntoWeek(data, today) >= RECAP_DAYS) return null
  const week = weeklyRollup(data, lastCompletedWeekStart(today, data.settings.weekStart), today, ctx)
  if (!week.complete || week.rate === null) return null
  const habits: HabitWeek[] = data.habits
    .filter((h) => !h.weeklyTarget)
    .map((h) => ({ id: h.id, name: h.name, ...habitWindow(h, ctx, week.from, week.to, today) }))
    .filter((h) => h.eligible > 0)
  const best = week.bestHabit ? { id: week.bestHabit.id, name: week.bestHabit.name } : null
  const nudge = habits
    .filter((h) => h.id !== best?.id && h.eligible >= 2 && h.done / h.eligible < NUDGE_BELOW)
    .sort((a, b) => a.done / a.eligible - b.done / b.eligible || b.eligible - a.eligible || a.name.localeCompare(b.name))[0] ?? null
  return { week, best, nudge, habits }
}

/* ---------- Next badge ---------- */

export interface BadgeHighlight { id: BadgeId; kind: 'streak' | 'perfect-day'; current: number; target: number }

const STREAK_TARGET: Partial<Record<BadgeId, number>> = { 'streak-7': 7, 'streak-30': 30, 'streak-100': 100 }

/**
 * Progress toward the next badge, only where there is a number worth showing and the person is partway there:
 * a streak badge once they are 30% of the way, or the first perfect day once some (not all) of today is done.
 * Otherwise null, and the badge still waits on Progress.
 * This reads the whole history (about 20 ms for a year of 12 habits), so callers run it off the tap path.
 */
export function badgeHighlight(data: Data, today: DateKey, ctx: Ctx = makeCtx(data), todayView?: DayView): BadgeHighlight | null {
  const next = derivedBadges(data, today, ctx).next
  if (!next) return null
  const view = todayView ?? buildDay(data, today, today, ctx)
  if (next === 'first-perfect-day') {
    if (view.paused || view.total < 2 || view.done === 0 || view.done === view.total) return null
    return { id: next, kind: 'perfect-day', current: view.done, target: view.total }
  }
  const target = STREAK_TARGET[next]
  if (!target) return null
  const current = bestStreak(view.rows)
  return current >= Math.max(2, Math.ceil(target * 0.3)) && current < target ? { id: next, kind: 'streak', current, target } : null
}

/* ---------- All three ---------- */

export interface Highlights { yesterday: YesterdayHighlight | null; recap: RecapHighlight | null; badge: BadgeHighlight | null }

export function buildHighlights(data: Data, today: DateKey, ctx: Ctx = makeCtx(data)): Highlights {
  return { yesterday: yesterdayHighlight(data, today, ctx), recap: recapHighlight(data, today, ctx), badge: badgeHighlight(data, today, ctx) }
}

/* ---------- Order and cap ---------- */

export interface RankContext {
  /** Read when the day opens or changes, never on a timer, so the strip never reorders under a finger. */
  part: DayPart
  /** 0 on the first day of the week. */
  weekDay: number
}

/** Season, Challenge and Insight keep the order they always had; the new cards slot in around them. */
const BASE: Record<CardId, number> = { season: 50, challenge: 45, yesterday: 35, insight: 30, badge: 25, recap: 20 }

export function cardPriority(id: CardId, c: RankContext): number {
  let p = BASE[id]
  if (id === 'recap') p += c.weekDay === 0 ? 70 : 15 // the week that just ended leads on its first day
  if (id === 'yesterday' && c.part === 'morning') p += 45 // mornings lead with yesterday
  if (id === 'badge' && c.part === 'evening') p += 20 // a nudge toward the badge while there is still evening left
  return p
}

/** The cards after Today, best first, cut so Today plus these never exceed `max`. Ties keep the order given. */
export function chooseCards(available: CardId[], c: RankContext, max = MAX_CARDS): CardId[] {
  return available
    .map((id, i) => ({ id, i, p: cardPriority(id, c) }))
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .slice(0, Math.max(0, Math.min(max, HARD_CAP) - 1))
    .map((x) => x.id)
}
