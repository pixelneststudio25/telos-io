import { describe, expect, it } from 'vitest'
import bank from '../content/quotes/telos-quotes-final.json'
import { dueOccasion, occasionQuote } from '../src/domain/quoteMoments'
import type { Quote } from '../src/domain/quotes'
import { wrapText } from '../src/lib/shareCard'

const base = { memory: { seen: [], week: '2026-12-21' }, today: '2026-12-28', weekStart: 1 as const, seasons: [], missed: false, perfect: false }

describe('quote moments', () => {
  it('shows at most one a day', () => {
    expect(dueOccasion({ ...base, perfect: true, memory: { seen: [], day: base.today } })).toBeNull()
  })
  it('puts a return ahead of a new week, and a new week ahead of a perfect day', () => {
    expect(dueOccasion({ ...base, missed: true })).toBe('return')
    expect(dueOccasion({ ...base, perfect: true })).toBe('week')
  })
  it('does not greet a new week on the first visit', () => {
    expect(dueOccasion({ ...base, memory: { seen: [] } })).toBeNull()
  })
  it('greets each Season once', () => {
    const seasons = [{ id: 's', name: 'S', startsAt: '2026-12-28', endsAt: '2027-02-01' }] as never
    expect(dueOccasion({ ...base, seasons })).toBe('season')
    expect(dueOccasion({ ...base, seasons, memory: { seen: [], season: 's' } })).toBeNull()
  })
  it('has a line for every occasion without faith quotes', () => {
    for (const o of ['perfect', 'return', 'week', 'season'] as const) expect(occasionQuote(bank as unknown as Quote[], o, false, [])).not.toBeNull()
  })
  it('wraps long text within the width', () => {
    const ctx = { measureText: (s: string) => ({ width: s.length * 10 }) as TextMetrics }
    expect(wrapText(ctx, 'one two three four', 90)).toEqual(['one two', 'three', 'four'])
  })
})
