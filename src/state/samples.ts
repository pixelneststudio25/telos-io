import { addDays, dow } from '../domain/dates'
import { isScheduled, itemsForDay } from '../domain/schedule'
import type { Data, DateKey, Habit, Log, Season } from '../domain/types'
import { defaultSettings } from '../domain/types'

/** Temporary test data so Today can be felt before the Add flow exists (Pass 4). */
export function sampleData(kind: 'short' | 'full', today: DateKey, keep: Data['settings'] = defaultSettings()): Data {
  const created = addDays(today, -14)
  const base = { days: [0, 1, 2, 3, 4, 5, 6], daysMode: 'set' as const, goal: 1, minutes: 10, items: [], allowedMisses: 0 as const, trackStreak: true, createdAt: created }
  const h = (id: string, order: number, p: Partial<Habit>): Habit => ({ ...base, id, order, name: id, type: 'done', timeOfDay: 'anytime', icon: 'sparkles', hue: 200, ...p })
  const habits: Habit[] = [
    h('water', 0, { name: 'Drink water', type: 'count', goal: 8, timeOfDay: 'anytime', icon: 'drop', hue: 205 }),
    h('read', 1, { name: 'Read 10 pages', timeOfDay: 'evening', reminder: '20:30', icon: 'book', hue: 28 }),
    h('routine', 2, {
      name: 'Morning routine', type: 'checklist', timeOfDay: 'morning', reminder: '07:00', icon: 'list', hue: 160, daysMode: 'derived',
      items: [
        { id: 'r1', name: 'Drink a glass of water', days: 'all', createdAt: created, order: 0 },
        { id: 'r2', name: 'Stretch for five minutes', days: [1, 3, 5], createdAt: created, order: 1 },
        { id: 'r3', name: 'Plan the week', days: [0], createdAt: created, order: 2 },
        { id: 'r4', name: 'Make the bed', days: 'all', createdAt: created, order: 3 },
      ],
    }),
    h('focus', 3, { name: 'Focus session', type: 'timer', minutes: 25, timeOfDay: 'afternoon', icon: 'timer', hue: 190 }),
  ]
  if (kind === 'full') {
    habits.push(
      h('workout', 4, { name: 'Workout', weeklyTarget: 4, timeOfDay: 'anytime', icon: 'dumbbell', hue: 12 }),
      h('walk', 5, { name: 'Evening walk', timeOfDay: 'evening', icon: 'leaf', hue: 140 }),
      h('journal', 6, { name: 'Journal', timeOfDay: 'evening', reminder: '21:30', icon: 'pencil', hue: 45 }),
    )
  }
  // Twelve days of history so streaks, the month sheet and the Yesterday pill have something to show.
  // Yesterday leaves Read (and Journal in the full set) open, so the pill reads "Yesterday, 2 open".
  const logs: Log[] = []
  const paused = () => false
  for (let i = 12; i >= 1; i--) {
    const date = addDays(today, -i)
    for (const habit of habits) {
      if (i === 1 && (habit.id === 'read' || habit.id === 'journal')) continue
      if (habit.weeklyTarget) { if (![1, 3, 4].includes(dow(date))) continue }
      else if (!isScheduled(habit, date, { paused })) continue
      if (habit.type === 'count') logs.push({ habitId: habit.id, date, done: true, value: habit.goal })
      else if (habit.type === 'timer') logs.push({ habitId: habit.id, date, done: true, seconds: habit.minutes * 60 })
      else if (habit.type === 'checklist') logs.push({ habitId: habit.id, date, done: true, items: itemsForDay(habit, date).map((x) => x.id) })
      else logs.push({ habitId: habit.id, date, done: true })
    }
  }
  const seasons: Season[] = kind === 'full'
    ? [{ id: 's1', name: '30-day sprint', startsAt: addDays(today, -11), endsAt: addDays(today, 18), intention: 'Small steps, every day.', habitIds: ['water', 'read'] }]
    : []
  return { habits, logs, notes: [], habitNotes: [], reflections: [], seasons, challenges: [], shields: [], settings: keep }
}
