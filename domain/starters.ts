import type { HabitIconName } from '../icons'
import { HABIT_PALETTE } from './palette'
import type { DateKey, Habit, HabitType, TimeOfDay } from './types'

/** Most starters a person can pick in setup. */
export const MAX_STARTERS = 5

export type AreaId = 'body' | 'mind' | 'work' | 'learning' | 'home' | 'people' | 'faith'

export interface Starter {
  id: string
  area: AreaId
  name: string
  type: Extract<HabitType, 'done' | 'count'>
  /** Count habits only. */
  goal?: number
  icon: HabitIconName
  /** Takes under ten seconds, so a first win is always one tap away. */
  quick?: boolean
}

export interface Area { id: AreaId; title: string; line: string }

export const AREAS: readonly Area[] = [
  { id: 'body', title: 'Body', line: 'Move, sleep, drink water' },
  { id: 'mind', title: 'Mind', line: 'Calm, breathe, reflect' },
  { id: 'work', title: 'Work and focus', line: 'Plan, focus, finish' },
  { id: 'learning', title: 'Learning', line: 'Read, practise, grow' },
  { id: 'home', title: 'Home and money', line: 'Tidy up, track spending' },
  { id: 'people', title: 'People', line: 'Call, message, show up' },
  { id: 'faith', title: 'Faith and gratitude', line: 'Pray, give thanks, be still' },
]

const s = (area: AreaId, id: string, name: string, icon: HabitIconName, p: Partial<Starter> = {}): Starter => ({ id: `${area}-${id}`, area, name, type: 'done', icon, ...p })

export const STARTERS: readonly Starter[] = [
  s('body', 'glass', 'Drink a glass of water', 'drop', { quick: true }),
  s('body', 'water8', 'Drink 8 glasses of water', 'waterBottle', { type: 'count', goal: 8 }),
  s('body', 'walk', 'Walk for 20 minutes', 'walking'),
  s('body', 'stretch', 'Stretch for five minutes', 'stretch'),
  s('body', 'sleep', 'Be in bed by 10:30 pm', 'sleep'),

  s('mind', 'breaths', 'Take three slow breaths', 'breathe', { quick: true }),
  s('mind', 'meditate', 'Meditate for five minutes', 'meditation'),
  s('mind', 'journal', 'Write in your journal', 'journal'),
  s('mind', 'phone', 'Put the phone down before bed', 'moon'),

  s('work', 'top3', 'Write down your top three', 'target', { quick: true }),
  s('work', 'focus', 'Work for one focused hour', 'focus'),
  s('work', 'plan', 'Plan tomorrow', 'list'),
  s('work', 'inbox', 'Clear your inbox', 'laptop'),

  s('learning', 'word', 'Learn one new word', 'language', { quick: true }),
  s('learning', 'read', 'Read 10 pages', 'book'),
  s('learning', 'practise', 'Practise a skill for 15 minutes', 'lightbulb'),
  s('learning', 'listen', 'Listen to something worth learning', 'headphones'),

  s('home', 'bed', 'Make the bed', 'bed', { quick: true }),
  s('home', 'tidy', 'Tidy for ten minutes', 'broom'),
  s('home', 'spend', 'Note down what you spent', 'wallet'),
  s('home', 'save', 'Put something aside', 'piggyBank'),

  s('people', 'message', 'Message someone you care about', 'heart', { quick: true }),
  s('people', 'call', 'Call a family member', 'heart'),
  s('people', 'thanks', 'Thank someone', 'star'),
  s('people', 'friend', 'Make time for a friend', 'sparkles'),

  s('faith', 'grateful', 'Name one thing you’re grateful for', 'pen', { quick: true }),
  s('faith', 'pray', 'Say your prayers', 'candle'),
  s('faith', 'read', 'Read something that grounds you', 'bookmark'),
  s('faith', 'still', 'Sit in stillness for five minutes', 'sunrise'),
]

export const startersFor = (area: AreaId): Starter[] => STARTERS.filter((x) => x.area === area)

export interface StarterPick { starter: Starter; timeOfDay: TimeOfDay }

/**
 * Turns picks into real habits created today: no history, no streak, no reminder.
 * Colours go round the palette in order so neighbours on Today never match. `order` is renumbered by the store.
 */
export function buildHabits(picks: readonly StarterPick[], today: DateKey, makeId: () => string): Habit[] {
  return picks.map(({ starter, timeOfDay }, i) => ({
    id: makeId(), name: starter.name, type: starter.type, days: [0, 1, 2, 3, 4, 5, 6], daysMode: 'set', items: [],
    goal: starter.type === 'count' ? starter.goal ?? 1 : 1, minutes: 10, timeOfDay,
    icon: starter.icon, hue: HABIT_PALETTE[i % HABIT_PALETTE.length], createdAt: today,
    allowedMisses: 0, trackStreak: true, order: i,
  }))
}
