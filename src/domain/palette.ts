import type { Habit } from './types'

/** Eight clearly different habit colours (hues), in the order new habits receive them. */
export const HABIT_PALETTE = [205, 174, 148, 34, 12, 270, 330, 48] as const
/** Hues habits got before colours rotated: 205 from the Add sheet, 200 from imported habits. */
export const DEFAULT_HUES: readonly number[] = [200, 205]

/** The next palette colour after the one the most recent habit uses, so neighbours on Today never match. */
export function nextHue(habits: Habit[]): number {
  const last = [...habits].sort((a, b) => b.order - a.order || b.createdAt.localeCompare(a.createdAt))[0]
  if (!last) return HABIT_PALETTE[0]
  const i = (HABIT_PALETTE as readonly number[]).indexOf(last.hue)
  return HABIT_PALETTE[(i + 1) % HABIT_PALETTE.length]
}

/** One-time fix for habits that all share the old default blue: spread them over the palette in list order. Returns only the habits that change. */
export function recolouredDefaults(habits: Habit[]): Habit[] {
  const sameBlue = habits.filter((h) => !h.archivedAt && DEFAULT_HUES.includes(h.hue)).sort((a, b) => a.order - b.order)
  if (sameBlue.length < 2) return []
  return sameBlue.map((h, i) => ({ ...h, hue: HABIT_PALETTE[i % HABIT_PALETTE.length] })).filter((h, i) => h.hue !== sameBlue[i].hue)
}
