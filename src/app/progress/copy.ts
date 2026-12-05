import type { RangeKey, RangeStats } from '../../domain/progress'
import { MIN_ELIGIBLE_DAYS } from '../../domain/progress'

/** All Progress wording lives here so tone can be reviewed in one place. Calm, specific, never punishing. */
export const RANGES: { key: RangeKey; label: string; long: string }[] = [
  { key: 'week', label: 'Week', long: 'Last 7 days' },
  { key: 'month', label: 'Month', long: 'Last 30 days' },
  { key: 'quarter', label: '3 months', long: 'Last 90 days' },
  { key: 'all', label: 'All', long: 'All time' },
]
export const rangeLong = (key: RangeKey) => RANGES.find((r) => r.key === key)?.long ?? ''

/** One plain sentence under the big number. */
export function heroSentence(rate: number): string {
  if (rate >= 90) return 'You are showing up almost every day.'
  if (rate >= 70) return 'A steady rhythm is forming.'
  if (rate >= 40) return 'Some days land, some do not. That is normal.'
  return 'Every day you show up counts. Keep it small.'
}

export interface HonestCopy { title: string; body: string }
/** Shown instead of a percentage while the range is too thin to judge. */
export function honestCopy(s: RangeStats, onlyWeekly: boolean): HonestCopy {
  if (onlyWeekly) return { title: 'Weekly goals count by the week', body: 'Your weekly habits are scored once a full week is done.' }
  return {
    title: 'Your first week is still forming',
    body: `${Math.min(s.eligibleDays, MIN_ELIGIBLE_DAYS)} of ${MIN_ELIGIBLE_DAYS} days so far. Your percentage appears after day ${MIN_ELIGIBLE_DAYS}.`,
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Plain-text summary for screen readers when the range changes. */
export function liveSummary(s: RangeStats, honest: boolean): string {
  const head = rangeLong(s.range)
  const core = honest ? 'Still taking shape.' : `${s.rate} percent consistency.`
  return `${head}. ${core} ${plural(s.completed, 'habit')} completed, ${plural(s.perfectDays, 'perfect day')}, best streak ${plural(s.bestStreak, 'day')}.`
}
