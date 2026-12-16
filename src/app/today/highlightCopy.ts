import type { BadgeHighlight, HabitLine, YesterdayHighlight } from '../../domain/highlights'

/** Wording for the extra Today cards, in one place for tone review. Calm, specific, American English, never punishing. */
export const yesterdayKicker = 'Yesterday'
export const badgeKicker = 'Next badge'

export function yesterdaySentence(h: Pick<YesterdayHighlight, 'done' | 'total'>): string {
  if (h.done === h.total) return 'Every habit was done.'
  if (h.done === 0) return 'A quiet day. Today is a fresh start.'
  return h.done / h.total >= 0.7 ? 'A steady day.' : 'Some landed and some did not.'
}
export const strongestLine = (s: HabitLine & { streak: number }) => `${s.name} is on a ${s.streak}-day run.`
export const nudgeLine = (name: string) => `${name} could use a nudge.`

export function badgeProgressLine(b: BadgeHighlight): string {
  if (b.kind === 'streak') return `${b.current} of ${b.target} days in a row`
  const left = b.target - b.current
  return left === 1 ? 'One more habit today.' : `${left} more habits today.`
}
export const badgeProgressLabel = (b: BadgeHighlight) => (b.kind === 'streak' ? 'Streak progress' : 'Today’s progress')

/** Detail sheet. */
export const reflectWeek = 'Reflect on your week'
export const reflectEdit = 'Edit your reflection'
export const sheetTitle = { yesterday: 'Yesterday', recap: 'Last week', badge: 'Next badge' } as const
export const doneHeading = 'Done'
export const notDoneHeading = 'Not done'
export const nothingLine = 'None'
export const openYesterday = 'Open yesterday'
export const openProgress = 'Open Progress'
export const closeLabel = 'Close'
export const weekHabitLine = (done: number, eligible: number) => `${done} of ${eligible} ${eligible === 1 ? 'day' : 'days'}`
export const detailsHint = 'Opens details.'
