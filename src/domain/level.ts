import { isDone } from './schedule'
import type { Data } from './types'

/**
 * Levels (Pass 9). One step for every `5 * n * (n + 1)` completed habit-days in all (10, 30, 60, 100, 150, ...).
 * Level 0 is the starting state and is never shown or celebrated. Kept apart from the reward rules so Progress can show
 * the level without loading them.
 */

/** Total completed habit-days needed to reach level n. */
export const levelThreshold = (n: number): number => 5 * n * (n + 1)

/** The level a running total of completions has reached. */
export function levelFor(total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  let n = Math.floor((Math.sqrt(1 + (4 * total) / 5) - 1) / 2)
  // The closed form can be off by one near a boundary in floating point, so settle it exactly.
  while (levelThreshold(n + 1) <= total) n++
  while (n > 0 && levelThreshold(n) > total) n--
  return n
}

export interface LevelProgress { level: number; /** Completions made since this level began. */ into: number; /** Completions this level takes in all. */ needed: number }

export function levelProgress(total: number): LevelProgress {
  const level = levelFor(total)
  const base = level === 0 ? 0 : levelThreshold(level)
  return { level, into: Math.max(0, Math.floor(total)) - base, needed: levelThreshold(level + 1) - base }
}

/**
 * Every day a habit was completed, across all habits including archived ones (records stand).
 * A skipped day never counts and a Shield day has no log, so neither counts. Logs of deleted habits are already gone.
 */
export function totalCompletions(data: Data): number {
  const habits = new Map(data.habits.map((h) => [h.id, h]))
  let n = 0
  for (const l of data.logs) {
    const h = habits.get(l.habitId)
    if (h && !l.skipped && isDone(h, l, l.date)) n++
  }
  return n
}

/** The level to show. It never drops: deleting archived habits removes their logs, but a level already shown stays. */
export function displayLevel(data: Data): number {
  return Math.max(levelFor(totalCompletions(data)), data.settings.rewards?.levelSeen ?? 0)
}

export interface LevelView { level: number; /** Completions since this level's own threshold (never negative). */ into: number; /** Completions this level takes in all. */ needed: number }

/**
 * What the Progress card shows. The level is the one already shown if that is higher than the derived one (deleted habits take their
 * logs with them), and the bar is then measured from that level's own threshold, so it reads 0 of N and never goes negative.
 */
export function levelView(data: Data): LevelView {
  const total = totalCompletions(data)
  const level = displayLevel(data)
  const base = level === 0 ? 0 : levelThreshold(level)
  return { level, into: Math.max(0, total - base), needed: levelThreshold(level + 1) - base }
}
