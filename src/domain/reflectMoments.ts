import type { DateKey, Reflection } from './types'

/**
 * The small, always-loaded half of reflections: which prompt belongs to which moment, and finding an answer.
 * The words and chips live in reflectPrompts.ts, which only loads when a reflection is written or read.
 * A test keeps the two files in step.
 */
export const CHALLENGE_PROMPT_ID = 'challenge-learned'
export const SEASON_PROMPT_ID = 'season-carry'
export const WEEK_PROMPT_IDS = ['week-worked', 'week-change'] as const

export const DAY_PROMPT_IDS = ['day-helped', 'day-blocked', 'day-proud'] as const

/** One day-end prompt a day, the same all day, changing at midnight. */
export function dayPromptId(date: DateKey): string {
  const [y, m, d] = date.split('-').map(Number)
  const n = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
  return DAY_PROMPT_IDS[((n % DAY_PROMPT_IDS.length) + DAY_PROMPT_IDS.length) % DAY_PROMPT_IDS.length]
}

/** The two week prompts take turns, a different one each week, decided only by the week's first day. */
export function weekPromptId(weekFrom: DateKey): string {
  const [y, m, d] = weekFrom.split('-').map(Number)
  const week = Math.floor(Date.UTC(y, m - 1, d) / (7 * 86_400_000))
  return WEEK_PROMPT_IDS[((week % WEEK_PROMPT_IDS.length) + WEEK_PROMPT_IDS.length) % WEEK_PROMPT_IDS.length]
}

/** The live (not deleted) answer for one moment, if there is one. */
export const reflectionFor = (reflections: Reflection[], date: DateKey, promptId: string): Reflection | undefined =>
  reflections.find((r) => !r.deletedAt && r.date === date && r.promptId === promptId)
