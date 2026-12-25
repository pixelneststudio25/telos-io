import type { DayDetail, HabitConsistency, RangeKey, RangeStats } from '../../domain/progress'
import { MIN_ELIGIBLE_DAYS } from '../../domain/progress'

/** All Progress wording lives here so tone can be reviewed in one place. Calm, specific, never punishing. */
export const RANGES: { key: RangeKey; label: string; long: string }[] = [
  { key: 'week', label: 'Week', long: 'Last 7 days' },
  { key: 'month', label: 'Month', long: 'Last 30 days' },
  { key: 'quarter', label: '3 months', long: 'Last 90 days' },
  { key: 'all', label: 'All', long: 'All time' },
]
export const highlightsRow = { title: 'Highlights', note: 'Last week, your next badge and more' }
export const highlightsTitle = 'Highlights'
export const highlightsEmpty = 'Nothing to highlight yet. Keep going and cards will appear here.'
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

// ---- P6.2: heatmap and per-habit bars ----

export const heatmapCopy = {
  title: 'Last 12 weeks',
  group: 'Daily history for the last 12 weeks. Use the arrow keys to move between days and Enter to open a day.',
  legendLess: 'Less',
  legendMore: 'More',
  legendPerfect: 'Every habit done',
  close: 'Close day details',
  nothingScheduled: 'Nothing was scheduled.',
}

const dateFmt = (opts: Intl.DateTimeFormatOptions, key: string) => new Intl.DateTimeFormat(undefined, opts).format(new Date(`${key}T12:00:00`))
export const dayTitle = (key: string) => dateFmt({ weekday: 'long', month: 'short', day: 'numeric' }, key)

/** One calm line per day. Never says missed or failed. */
export function daySummary(d: DayDetail): string {
  if (d.total === 0) return heatmapCopy.nothingScheduled
  if (d.perfect) return 'Every habit done.'
  return `${d.done} of ${d.total} done${d.today && d.open > 0 ? ' so far' : ''}.`
}

/** Label for one heatmap cell, read by screen readers. */
export function cellLabel(c: { date: string; state: string; done: number; total: number; today: boolean }): string {
  const day = dayTitle(c.date)
  if (c.state === 'none') return `${day}. Nothing scheduled.`
  if (c.state === 'perfect') return `${day}. Every habit done.`
  return `${day}. ${c.done} of ${c.total} done${c.today ? ' so far' : ''}.`
}

export const barsCopy = {
  title: 'By habit',
  empty: 'Your habits appear here once they have days to score.',
  forming: 'Still forming',
}
export const barName = (r: HabitConsistency) => r.habit.name
export const barDetail = (r: HabitConsistency) => `${r.completed} of ${r.eligible} ${r.unit === 'weeks' ? (r.eligible === 1 ? 'week' : 'weeks') : (r.eligible === 1 ? 'day' : 'days')}${r.habit.archivedAt ? ' · archived' : ''}`
export const barLabel = (r: HabitConsistency) => `${r.habit.name}. ${r.rate === null ? barsCopy.forming : `${r.rate} percent`}. ${barDetail(r)}. Open habit.`
