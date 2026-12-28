/**
 * Full-screen quote moments (Pass 17.4). Pure rules only: which occasion is due, if any, and which line it gets.
 * At most one a day, and a level-up or badge always comes first.
 */
import { addDays, dow } from './dates'
import type { Quote } from './quotes'
import type { DateKey, Season } from './types'

export type Occasion = NonNullable<Quote['occasion']>

/** Kept on this phone. `day` is the last day that had its moment, `week` the last week looked at. */
export interface MomentMemory { day?: DateKey; week?: DateKey; season?: string; seen: string[] }

export const weekStartOf = (day: DateKey, weekStart: 0 | 1): DateKey => addDays(day, -((dow(day) - weekStart + 7) % 7))

/** A Season is new for its first week. */
export const newSeason = (seasons: readonly Season[], today: DateKey): Season | undefined =>
  seasons.find((s) => !s.endedAt && s.startsAt <= today && s.endsAt >= today && s.startsAt > addDays(today, -7))

export function dueOccasion(o: {
  memory: MomentMemory; today: DateKey; weekStart: 0 | 1; seasons: readonly Season[]
  /** Yesterday had habits due and none was done, after earlier days with some done. */
  missed: boolean
  /** Every habit due today is done. */
  perfect: boolean
}): Occasion | null {
  const { memory, today } = o
  if (memory.day === today) return null
  const season = newSeason(o.seasons, today)
  if (season && season.id !== memory.season) return 'season'
  if (o.missed) return 'return'
  if (memory.week && memory.week < weekStartOf(today, o.weekStart)) return 'week'
  return o.perfect ? 'perfect' : null
}

/** A line written for this occasion, not repeating until all of them have been shown. */
export function occasionQuote(items: readonly Quote[], occasion: Occasion, faith: boolean, seen: readonly string[], pick = Math.random()): Quote | null {
  const pool = items.filter((q) => q.occasion === occasion && q.confidence === 'high' && (faith || !q.faith))
  const fresh = pool.filter((q) => !seen.includes(q.id))
  const from = fresh.length ? fresh : pool
  return from[Math.floor(pick * from.length)] ?? null
}
