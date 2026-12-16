import { CHALLENGE_PROMPT_ID, SEASON_PROMPT_ID, reflectionFor, weekPromptId } from './reflectMoments'
import type { DateKey } from './types'

export type PromptMoment = 'day' | 'week' | 'challenge' | 'season'
export interface PromptChip { id: string; label: string }
export interface Prompt { id: string; moment: PromptMoment; title: string; chips: PromptChip[] }

const chips = (...labels: [string, string][]): PromptChip[] => labels.map(([id, label]) => ({ id, label }))

/**
 * Every reflection prompt, with its quick-pick chips. All the wording lives here; ids are stored with each answer, so
 * never reuse or rename an id. Chips only seed the text: the answer is always what the person typed.
 */
export const PROMPTS: Prompt[] = [
  { id: 'day-helped', moment: 'day', title: 'What helped you today?', chips: chips(['plan', 'Planned ahead'], ['start', 'A small start'], ['rest', 'Good rest'], ['support', 'Someone’s support']) },
  { id: 'day-blocked', moment: 'day', title: 'What got in the way?', chips: chips(['energy', 'Low energy'], ['busy', 'Too busy'], ['forgot', 'Forgot'], ['hard-start', 'Hard start']) },
  { id: 'day-proud', moment: 'day', title: 'What are you proud of today?', chips: chips(['showed-up', 'Showing up'], ['hard-thing', 'Finishing something hard'], ['streak', 'Keeping a streak']) },
  { id: 'week-worked', moment: 'week', title: 'What worked this week?', chips: chips(['early', 'Earlier start'], ['fewer', 'Fewer habits'], ['reminders', 'Better reminders']) },
  { id: 'week-change', moment: 'week', title: 'What will you change next week?', chips: chips(['smaller', 'Smaller goals'], ['rest-day', 'A rest day'], ['new-time', 'A new time']) },
  { id: 'challenge-learned', moment: 'challenge', title: 'What did this challenge teach you?', chips: chips(['small-steps', 'Smaller steps work'], ['more', 'I can do more than I thought'], ['hard-days', 'I need a plan for hard days']) },
  { id: 'season-carry', moment: 'season', title: 'What will you carry into the next Season?', chips: chips(['routine', 'My best routine'], ['reminders', 'My reminders'], ['pace', 'My pace']) },
]

export const promptById = (id: string): Prompt | undefined => PROMPTS.find((p) => p.id === id)
export const DAY_PROMPTS = PROMPTS.filter((p) => p.moment === 'day')
/** The title of an answer's prompt; an id this version does not know (from a newer app) reads as plain "Reflection". */
export const promptTitle = (id: string) => promptById(id)?.title ?? 'Reflection'

/** One day-end prompt a day, the same all day, changing at midnight. */
export function dayPrompt(date: DateKey): Prompt {
  const [y, m, d] = date.split('-').map(Number)
  const n = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
  return DAY_PROMPTS[((n % DAY_PROMPTS.length) + DAY_PROMPTS.length) % DAY_PROMPTS.length]
}

export const weekPrompt = (weekFrom: DateKey): Prompt => promptById(weekPromptId(weekFrom))!
export const challengePrompt = promptById(CHALLENGE_PROMPT_ID)!
export const seasonPrompt = promptById(SEASON_PROMPT_ID)!
export { reflectionFor }
