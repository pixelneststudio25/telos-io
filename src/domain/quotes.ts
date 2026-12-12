/**
 * Daily quotes (WS10). Pure rules only: which quotes may be shown, and which one a given day gets.
 * The words live in `content/quotes/telos-quotes-final.json` and load on demand (see `lib/quoteBank.ts`).
 *
 * The pick depends on nothing but the date and the part of the day: no stored state, works offline, and the
 * same all day. It never changes while a screen is open.
 */
export type QuoteKind = 'classic' | 'proverb' | 'original'
export type QuoteMoment = 'any' | 'morning' | 'evening'

export interface Quote {
  id: string
  text: string
  /** Null for lines written for Telos. "Proverb" (or a nationality plus "proverb") for proverbs. */
  author: string | null
  source: string | null
  kind: QuoteKind
  /** "medium" means the wording or attribution still needs a spot-check against its source. */
  confidence: 'high' | 'medium'
  tone: string[]
  moment: QuoteMoment
  faith: boolean
}

import { type DayPart } from './dayPart'
export { EVENING_STARTS, MORNING_ENDS, dayPart, type DayPart } from './dayPart'

/**
 * What may be shown on a device: wording that has been checked against its source, and nothing faith-specific.
 * A quote joins the rotation when its `confidence` is raised to "high" after the spot-check.
 */
export const showable = (q: Quote): boolean => q.confidence === 'high' && !q.faith

/** Whole days since 1970-01-01 for a "YYYY-MM-DD" key, or null when it is not one. */
export function epochDay(dayKey: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey)
  if (!m) return null
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000)
}

/** FNV-1a: a small stable hash, so the order below does not depend on how the file happens to be sorted. */
function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}

const orders = new WeakMap<readonly Quote[], Quote[]>()
/** The showable quotes in a fixed, well-mixed order. Every quote comes up once before any repeats. */
export function orderQuotes(items: readonly Quote[]): Quote[] {
  const hit = orders.get(items)
  if (hit) return hit
  const out = items.filter(showable).sort((a, b) => hash(a.id) - hash(b.id) || (a.id < b.id ? -1 : 1))
  orders.set(items, out)
  return out
}

/** The quote for a day. A quote that does not fit the part of the day is skipped for the next one in order. */
export function pickQuote(items: readonly Quote[], dayKey: string, part: DayPart): Quote | null {
  const day = epochDay(dayKey)
  const order = orderQuotes(items)
  if (day === null || order.length === 0) return null
  for (let i = 0; i < order.length; i++) {
    const q = order[(day + i) % order.length]
    if (q.moment === 'any' || q.moment === part) return q
  }
  return null
}

/** "Marcus Aurelius", "Proverb", "Japanese proverb", or null for a line written for Telos. */
export const attribution = (q: Quote): string | null => (q.kind === 'original' ? null : q.author?.trim() || null)
