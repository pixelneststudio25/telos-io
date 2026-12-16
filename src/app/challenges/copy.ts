import type { ChallengeDayState } from '../../domain/challenge'
import type { Challenge, ChallengeEndReason, ChallengeLength } from '../../domain/types'

/** All Challenge wording lives here so tone can be reviewed in one place. Calm, specific, never punishing. */
export const LENGTHS: { value: ChallengeLength; label: string; note: string }[] = [
  { value: 7, label: '7 days', note: 'A short reset' },
  { value: 30, label: '30 days', note: 'A month of rhythm' },
  { value: 66, label: '66 days', note: 'A longer commitment' },
]
export const defaultName = (length: number) => `${length}-day challenge`

export const sectionTitle = 'Challenges'
export const startLabel = 'Start a challenge'
export const startAgainLabel = 'Start again'
export const noEligibleNote = 'Add a daily habit first. Challenges count every habit in the set, every day it is due.'
export const historyLabel = 'Challenge history'
export const historyEmpty = 'Finished challenges will be kept here.'
export const missedNote = 'That’s okay. Start again when you’re ready.'
export const completedNote = (name: string) => `${name} is complete.`
export const weeklyReason = 'Weekly goals can’t join a challenge. They have no set days.'

export const endedCopy = (reason: ChallengeEndReason): string => {
  if (reason === 'missed') return missedNote
  if (reason === 'habits-removed') return 'The habits in this challenge were archived, so it ended quietly. It stays in your history.'
  return 'You stopped this challenge. It stays in your history.'
}

/** One sentence about today, for the detail screen and the Today card. */
export const todaySentence: Record<ChallengeDayState, string> = {
  open: 'Finish every habit in the set today to count it.',
  done: 'Today counts. Well done.',
  saved: 'A Shield covered today, so it counts.',
  rest: 'Nothing in this set is due today. Your count holds.',
  paused: 'Pause is on. Your count holds.',
  frozen: 'Everything due today was skipped. Your count holds.',
  missed: '',
  future: '',
}

/** Plain label for one evaluated day in an attempt's history. Never says missed or failed. */
export const dayLabel: Record<ChallengeDayState, string> = {
  done: 'Done', saved: 'Covered by a Shield', open: 'Not finished', rest: 'Rest day', paused: 'Paused', frozen: 'Skipped', missed: 'Not finished', future: '',
}

export const closeout = {
  kicker: 'Challenge complete',
  body: (c: Pick<Challenge, 'length' | 'habitIds'>) => `${c.length} days, every one counted. ${c.habitIds.length === 1 ? 'One habit' : `${c.habitIds.length} habits`}, kept.`,
  done: 'Done',
  view: 'See the challenge',
  reflect: 'Reflect on this challenge',
  reflectEdit: 'Edit your reflection',
  badge: 'New badge: First challenge complete',
}
