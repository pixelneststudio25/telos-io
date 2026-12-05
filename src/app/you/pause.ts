import { addDays } from '../../domain/dates'
import type { DateKey, Settings } from '../../domain/types'

export type Pause = NonNullable<Settings['pause']>
export type PauseStatus = 'off' | 'scheduled' | 'active' | 'ended'

/** Where a pause stands today. 'ended' means a past range is still stored; it affects no day from today on. */
export function pauseStatus(p: Settings['pause'], today: DateKey): PauseStatus {
  if (!p) return 'off'
  if (p.from > today) return 'scheduled'
  return !p.to || today <= p.to ? 'active' : 'ended'
}

/** Build a pause. An end date before the start is clamped to the start, so the range is never inverted. */
export function makePause(from: DateKey, to?: DateKey): Pause {
  return to ? { from, to: to < from ? from : to } : { from }
}

/**
 * Resume now. A pause that has already covered days keeps them (it ends yesterday), so past streaks do not change.
 * A pause that has not covered any day yet (starts today or later) is simply removed.
 */
export function resumePause(p: Pause, today: DateKey): Settings['pause'] {
  return p.from >= today ? undefined : { from: p.from, to: addDays(today, -1) }
}

/** Whole days in a closed range, inclusive. Used for "N days so far" copy. */
export function daysBetween(from: DateKey, to: DateKey): number {
  const a = Date.parse(`${from}T12:00:00Z`), b = Date.parse(`${to}T12:00:00Z`)
  return Math.max(0, Math.round((b - a) / 86_400_000) + 1)
}
