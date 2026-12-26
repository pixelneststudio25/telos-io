import { splitKey, type Items } from './syncRecords'
import type { Data, DateKey, Habit, Settings } from './types'

/** Item kinds that are history. Fresh start clears them; the server refuses older copies of them. */
const HISTORY = new Set(['log', 'shield', 'challenge'])

const later = (a: DateKey, b: DateKey) => (a > b ? a : b)

/**
 * Fresh start: history, streaks, badges and level begin again today. Habits, checklists, Seasons, reminders,
 * settings, notes and reflections stay. Used signed in and signed out.
 */
export function freshStart(data: Data, today: DateKey): Data {
  return {
    ...data,
    logs: [],
    shields: [],
    challenges: [],
    // A habit waiting for a future Season keeps its later start.
    habits: data.habits.map((h) => ({ ...h, createdAt: later(h.createdAt, today) })),
    // A finished Season has nothing left to sum up, so its close-out never opens on empty numbers.
    seasons: data.seasons.map((s) => (s.endsAt < today && !s.closeoutSeenAt ? { ...s, closeoutSeenAt: today } : s)),
    settings: { ...data.settings, rewards: { badgesSeen: [], levelSeen: 0 }, historyFrom: today },
  }
}

export interface ResetNews {
  /** When the reset happened, in milliseconds. */
  at: number
  /** The same moment as a day on this phone. */
  date: DateKey
  /** Rows just pulled that are live, by key, with the time each was edited. */
  live: Map<string, { data: unknown; editedAt: number }>
}

/**
 * The part of a Fresh start that a device does when it first learns of one, after taking in the server's rows.
 * History stays only if it was made after the reset, or the server holds it (a restored backup). `known` is what sync
 * knows about each item; entries for dropped history go too, so nothing is sent for them.
 * Habits and settings edited on the server after the reset are the truth for where history starts.
 */
export function applyReset(items: Items, known: Record<string, { at?: string }>, news: ResetNews): void {
  const afterReset = (key: string) => { const t = known[key]?.at; return !!t && Date.parse(t) > news.at }
  for (const key of new Set([...items.keys(), ...Object.keys(known)])) {
    if (!HISTORY.has(splitKey(key).kind) || news.live.has(key) || afterReset(key)) continue
    items.delete(key)
    delete known[key]
  }
  for (const [key, value] of items) {
    const { kind } = splitKey(key)
    if (kind !== 'habit' && kind !== 'settings') continue
    const row = news.live.get(key)
    const server = row && row.editedAt > news.at ? row.data : undefined
    if (kind === 'habit') {
      const mine = value as Habit
      const createdAt = server ? (server as Habit).createdAt : later(mine.createdAt, news.date)
      if (createdAt !== mine.createdAt) items.set(key, { ...mine, createdAt })
    } else {
      const theirs = server as Settings | undefined
      const next: Settings = { ...(value as Settings), rewards: theirs ? theirs.rewards : { badgesSeen: [], levelSeen: 0 }, historyFrom: theirs ? theirs.historyFrom : news.date }
      if (next.rewards === undefined) delete next.rewards
      if (next.historyFrom === undefined) delete next.historyFrom
      items.set(key, next)
    }
  }
}
