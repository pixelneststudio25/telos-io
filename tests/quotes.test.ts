import { describe, expect, it } from 'vitest'
import { EVENING_STARTS, MORNING_ENDS, AWAY_MS, attribution, dayPart, nextQuote, poolFor, showable, type Quote, type QuoteMemory } from '../src/domain/quotes'
import { loadBank } from '../scripts/validate-quotes.mjs'

const bank = loadBank() as Quote[]
const q = (id: string, over: Partial<Quote> = {}): Quote => ({ id, text: `Line ${id}.`, author: null, source: null, kind: 'original', confidence: 'high', tone: ['steady'], moment: 'any', faith: false, ...over })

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
    const order = poolFor(bank, 'midday', true)
    expect(order.length).toBe(bank.filter((x) => x.confidence === 'high' && x.moment === 'any' && !x.occasion).length)
    expect(order.every((x) => x.confidence === 'high')).toBe(true)
    expect(order.length).toBeGreaterThanOrEqual(90)
  })
})

describe('rotation', () => {
  const items = [q('a'), q('b'), q('c'), q('f', { faith: true }), q('e', { moment: 'evening' })]
  const at = (now: number, memory: QuoteMemory | null, another = false, faith = false) => nextQuote(items, memory, { now, part: 'midday', faith, another })!

  it('keeps the quote for a short absence and changes it after three hours', () => {
    const first = at(0, null)
    const soon = at(AWAY_MS - 1, first.memory)
    expect(soon.quote.id).toBe(first.quote.id)
    // Counted from the last look, not from when the quote first appeared.
    expect(at(AWAY_MS + 5, soon.memory).quote.id).toBe(first.quote.id)
    expect(at(soon.memory.at + AWAY_MS, soon.memory).quote.id).not.toBe(first.quote.id)
  })
  it('uses the whole pool before repeating, and never repeats the one on screen', () => {
    let step = at(0, null)
    const ids = [step.quote.id]
    for (let i = 0; i < 8; i++) { const next = at(0, step.memory, true); expect(next.quote.id).not.toBe(step.quote.id); step = next; ids.push(step.quote.id) }
    expect(new Set(ids.slice(0, 3))).toEqual(new Set(['a', 'b', 'c']))
    expect(new Set(ids.slice(3, 6))).toEqual(new Set(['a', 'b', 'c']))
  })
  it('includes faith lines only when asked, and drops one that is showing when switched off', () => {
    expect(poolFor(items, 'midday', false).map((x) => x.id).sort()).toEqual(['a', 'b', 'c'])
    expect(poolFor(items, 'midday', true)).toHaveLength(4)
    expect(at(1, { id: 'f', at: 0, seen: ['f'] }).quote.faith).toBe(false)
  })
  it('keeps morning and evening lines to their part of the day', () => {
    expect(poolFor(items, 'evening', false).map((x) => x.id)).toContain('e')
    expect(poolFor(items, 'morning', false).map((x) => x.id)).not.toContain('e')
    expect(nextQuote([], null, { now: 0, part: 'midday', faith: false })).toBeNull()
  })
})

describe('attribution', () => {
  it('names the author or the proverb, and nothing for lines written for Telos', () => {
    expect(attribution(q('a'))).toBeNull()
    expect(attribution(q('b', { kind: 'classic', author: 'Seneca', source: 'Epistles 101' }))).toBe('Seneca')
    expect(attribution(q('c', { kind: 'proverb', author: 'Japanese proverb' }))).toBe('Japanese proverb')
  })
})
