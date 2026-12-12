import { describe, expect, it } from 'vitest'
import { EVENING_STARTS, MORNING_ENDS, attribution, dayPart, epochDay, orderQuotes, pickQuote, showable, type Quote } from '../src/domain/quotes'
import { loadBank } from '../scripts/validate-quotes.mjs'

const bank = loadBank() as Quote[]
const q = (id: string, over: Partial<Quote> = {}): Quote => ({ id, text: `Line ${id}.`, author: null, source: null, kind: 'original', confidence: 'high', tone: ['steady'], moment: 'any', faith: false, ...over })
const key = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10)
const START = epochDay('2026-12-11')!

describe('part of the day', () => {
  it('is morning before 12:00, evening from 17:00, midday between', () => {
    expect([0, 6, MORNING_ENDS - 1].map(dayPart)).toEqual(['morning', 'morning', 'morning'])
    expect([MORNING_ENDS, 14, EVENING_STARTS - 1].map(dayPart)).toEqual(['midday', 'midday', 'midday'])
    expect([EVENING_STARTS, 21, 23].map(dayPart)).toEqual(['evening', 'evening', 'evening'])
  })
})

describe('which quotes may be shown', () => {
  it('holds back anything whose wording has not been checked, and anything faith-specific', () => {
    expect(showable(q('q001'))).toBe(true)
    expect(showable(q('q002', { confidence: 'medium' }))).toBe(false)
    expect(showable(q('q003', { faith: true }))).toBe(false)
  })
  it('on the real bank, rotates only the checked quotes', () => {
    const order = orderQuotes(bank)
    expect(order.length).toBe(bank.filter((x) => x.confidence === 'high' && !x.faith).length)
    expect(order.every((x) => x.confidence === 'high')).toBe(true)
    expect(order.length).toBeGreaterThanOrEqual(90)
  })
})

describe('the pick for a day', () => {
  it('is the same every time for the same day and part of the day', () => {
    for (let d = 0; d < 30; d++) expect(pickQuote(bank, key(START + d), 'midday')?.id).toBe(pickQuote(bank, key(START + d), 'midday')?.id)
  })
  it('does not depend on the order the file lists the quotes in', () => {
    const shuffled = [...bank].reverse()
    for (let d = 0; d < 40; d++) expect(pickQuote(shuffled, key(START + d), 'morning')?.id).toBe(pickQuote(bank, key(START + d), 'morning')?.id)
  })
  it('gives a different quote each day, and none repeats until the whole bank has been used', () => {
    const n = orderQuotes(bank).length
    const seen = new Set<string>()
    for (let d = 0; d < n; d++) seen.add(pickQuote(bank.filter((x) => x.moment === 'any'), key(START + d), 'midday')!.id)
    const anyCount = orderQuotes(bank.filter((x) => x.moment === 'any')).length
    expect(seen.size).toBe(Math.min(n, anyCount))
  })
  it('never offers a morning line in the evening, an evening line in the morning, or either at midday', () => {
    const byId = new Map(bank.map((x) => [x.id, x]))
    for (let d = 0; d < 400; d++) {
      const k = key(START + d)
      expect(['any', 'morning']).toContain(byId.get(pickQuote(bank, k, 'morning')!.id)!.moment)
      expect(['any', 'evening']).toContain(byId.get(pickQuote(bank, k, 'evening')!.id)!.moment)
      expect(byId.get(pickQuote(bank, k, 'midday')!.id)!.moment).toBe('any')
    }
  })
  it('steps past a line that does not fit the part of the day to the next one in order', () => {
    const items = [q('q001', { moment: 'evening' }), q('q002'), q('q003', { moment: 'morning' })]
    const order = orderQuotes(items)
    for (let d = 0; d < 9; d++) {
      const got = pickQuote(items, key(START + d), 'midday')!
      expect(got.moment).toBe('any')
      expect(got.id).toBe('q002')
    }
    expect(order).toHaveLength(3)
  })
  it('returns null for an empty or fully held-back bank, and for a bad day key', () => {
    expect(pickQuote([], '2026-12-11', 'morning')).toBeNull()
    expect(pickQuote([q('q001', { confidence: 'medium' })], '2026-12-11', 'morning')).toBeNull()
    expect(pickQuote(bank, 'not-a-day', 'morning')).toBeNull()
    expect(pickQuote([q('q001', { moment: 'evening' })], '2026-12-11', 'morning')).toBeNull()
  })
})

describe('attribution', () => {
  it('names the author or the proverb, and nothing for lines written for Telos', () => {
    expect(attribution(q('a'))).toBeNull()
    expect(attribution(q('b', { kind: 'classic', author: 'Seneca', source: 'Epistles 101' }))).toBe('Seneca')
    expect(attribution(q('c', { kind: 'proverb', author: 'Japanese proverb' }))).toBe('Japanese proverb')
  })
})
