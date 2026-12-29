import type { HabitIconName } from '../icons'
import { HABIT_PALETTE } from './palette'
import type { DateKey, Habit, Ritual, TimeOfDay } from './types'

export interface FaithHabit { id: string; name: string; icon: HabitIconName; time: TimeOfDay; on: boolean; weekly?: boolean; sunday?: boolean; reminder?: string; ritual?: Ritual }

export const FAITH_HABITS: readonly FaithHabit[] = [
  { id: 'prayer-am', name: 'Morning prayer', icon: 'sunrise', time: 'morning', on: true },
  { id: 'confess', name: 'Daily confessions', icon: 'candle', time: 'morning', on: true, reminder: '07:00', ritual: 'confessions' },
  { id: 'bible', name: 'Read the Bible', icon: 'book', time: 'morning', on: true },
  { id: 'meditate', name: 'Meditate on one verse', icon: 'bookmark', time: 'anytime', on: true },
  { id: 'prayer-pm', name: 'Evening prayer', icon: 'moon', time: 'evening', on: true },
  { id: 'gratitude', name: 'Gratitude journal', icon: 'journal', time: 'evening', on: true, reminder: '20:00', ritual: 'gratitude' },
  { id: 'church', name: 'Church service', icon: 'heart', time: 'morning', on: true, sunday: true },
  { id: 'worship', name: 'Worship', icon: 'headphones', time: 'anytime', on: false },
  { id: 'memorise', name: 'Memorise scripture', icon: 'lightbulb', time: 'anytime', on: false },
  { id: 'encourage', name: 'Encourage or pray for someone', icon: 'star', time: 'anytime', on: false },
  { id: 'fellowship', name: 'Fellowship or Bible study', icon: 'sparkles', time: 'anytime', on: false, weekly: true },
  { id: 'serve', name: 'Serve or give', icon: 'heart', time: 'anytime', on: false, weekly: true },
  { id: 'fast', name: 'Fasting', icon: 'drop', time: 'anytime', on: false, weekly: true },
]

/** The chosen habits, leaving out any the person already has by name. */
export function buildFaithHabits(ids: readonly string[], existing: readonly Habit[], today: DateKey, makeId: () => string): Habit[] {
  const have = new Set(existing.filter((h) => !h.archivedAt).map((h) => h.name.toLowerCase()))
  const base = existing.reduce((n, h) => Math.max(n, h.order + 1), 0)
  return FAITH_HABITS.filter((f) => ids.includes(f.id) && !have.has(f.name.toLowerCase())).map((f, i) => ({
    id: makeId(), name: f.name, type: 'done', days: f.sunday ? [0] : [0, 1, 2, 3, 4, 5, 6], daysMode: 'set', items: [], goal: 1, minutes: 10,
    ...(f.weekly ? { weeklyTarget: 1 } : {}), ...(f.reminder ? { reminder: f.reminder } : {}), ...(f.ritual ? { ritual: f.ritual } : {}),
    timeOfDay: f.time, icon: f.icon, hue: HABIT_PALETTE[(base + i) % HABIT_PALETTE.length], createdAt: today, allowedMisses: 0, trackStreak: true, order: base + i,
  }))
}
