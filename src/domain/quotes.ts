/**
 * Daily quotes (WS10). Pure rules only: which quotes may be shown, and which one a given day gets.
 * The words live in `content/quotes/telos-quotes-final.json` and load on demand (see `lib/quoteBank.ts`).
 *
 * A new quote comes after a few hours away, or when the person asks for another. None repeats until the rest have
 * been seen, and it never changes by itself while a screen is open.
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
  /** Written for one special moment (Pass 17.4 shows these full screen). */
  occasion?: 'perfect' | 'return' | 'week' | 'season'
}

import { type DayPart } from './dayPart'
export { EVENING_STARTS, MORNING_ENDS, dayPart, type DayPart } from './dayPart'

/**
 * What may be shown on a device: wording that has been checked against its source, and faith lines only when asked for.
 * A quote joins the rotation when its `confidence` is raised to "high" after the spot-check.
 */
export const showable = (q: Quote, faith = false): boolean => q.confidence === 'high' && (faith || !q.faith) && !q.occasion

/** FNV-1a: a small stable hash, so the order below does not depend on how the file happens to be sorted. */
function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}

/** The quotes that may show at this part of the day, in a fixed, well-mixed order. */
export const poolFor = (items: readonly Quote[], part: DayPart, faith: boolean): Quote[] =>
  items.filter((q) => showable(q, faith) && (q.moment === 'any' || q.moment === part))
    .sort((a, b) => hash(a.id) - hash(b.id) || (a.id < b.id ? -1 : 1))

/** How long away before a visit brings a new quote. */
export const AWAY_MS = 3 * 60 * 60 * 1000

/** What this phone remembers: the quote on show, when Today was last looked at, and what has been seen. */
export interface QuoteMemory { id: string; at: number; seen: string[] }

/** Keeps the current quote for a short absence; after a long one, or on request, moves to one not yet seen. */
export function nextQuote(items: readonly Quote[], memory: QuoteMemory | null, o: { now: number; part: DayPart; faith: boolean; another?: boolean }): { quote: Quote; memory: QuoteMemory } | null {
  const pool = poolFor(items, o.part, o.faith)
  if (pool.length === 0) return null
  const current = pool.find((q) => q.id === memory?.id)
  let seen = memory?.seen ?? []
  if (current && memory && !o.another && o.now - memory.at < AWAY_MS) return { quote: current, memory: { id: current.id, at: o.now, seen } }
  let fresh = pool.filter((q) => !seen.includes(q.id))
  if (fresh.length === 0) {
    // Everything that fits has been seen: start that set again, without repeating the one on screen.
    const ids = new Set(pool.map((q) => q.id))
    seen = seen.filter((id) => !ids.has(id))
    fresh = pool.filter((q) => q.id !== memory?.id || pool.length === 1)
  }
  const quote = fresh[0]
  return { quote, memory: { id: quote.id, at: o.now, seen: [...seen, quote.id] } }
}

/** "Marcus Aurelius", "Proverb", "Japanese proverb", or null for a line written for Telos. */
export const attribution = (q: Quote): string | null => (q.kind === 'original' ? null : q.author?.trim() || null)
