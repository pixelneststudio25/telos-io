import { weekdayName, type Insight } from '../../domain/insights'
import type { WeekRollup } from '../../domain/progress'
import { fromKey } from '../../domain/dates'
import type { Settings } from '../../domain/types'

/** All insight and recap wording, in one place for tone review. Calm, specific, American English, never punishing. */
export const insightKicker = 'Insight'

export function insightText(i: Insight): string {
  const name = i.habitName ?? 'This habit'
  switch (i.id) {
    case 'near-record':
      return i.gap === 0
        ? `${name} is on your longest streak yet: ${i.streak} days.`
        : `${name} is ${i.gap === 1 ? 'one day' : 'two days'} away from your longest streak of ${i.best} days.`
    case 'best-weekday':
      return `${weekdayName(i.weekday ?? 0)}s are your strongest days lately.`
    case 'improving':
      return `${name} has been steadier this week: ${i.thisDone} of ${i.thisTotal} days, up from ${i.prevDone} of ${i.prevTotal}.`
    case 'slipping':
      return `${name} has been quieter this week. A smaller version still counts, if you want to ease back in.`
    case 'perfect-week':
      return 'Last week, every habit was done on every scheduled day.'
  }
}

const md = (key: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(fromKey(key))
const day = (key: string) => new Intl.DateTimeFormat(undefined, { day: 'numeric' }).format(fromKey(key))
export const recapRange = (w: Pick<WeekRollup, 'from' | 'to'>) => (w.from.slice(0, 7) === w.to.slice(0, 7) ? `${md(w.from)} – ${day(w.to)}` : `${md(w.from)} – ${md(w.to)}`)

export const recapKicker = (w: Pick<WeekRollup, 'from' | 'to'>) => `Last week · ${recapRange(w)}`
export const recapHeadline = (w: WeekRollup) => `${w.completed} of ${w.eligible} habits done`
export const recapPerfect = (n: number) => `${n} perfect ${n === 1 ? 'day' : 'days'}`
export const recapBest = (name: string) => `Strongest habit: ${name}`

/** One gentle sentence for the week. */
export function recapSentence(w: WeekRollup): string {
  if (w.rate === null) return 'A short week, so there is not much to read yet.'
  if (w.rate === 100) return 'Every habit, every day it was scheduled.'
  if (w.rate >= 70) return 'A steady week.'
  if (w.rate >= 40) return 'Some days landed and some did not. That is a normal week.'
  return 'A quiet week. The next one is a clean page.'
}

export const rewardOf = (s: Pick<Settings, 'reward'>) => s.reward
