import { describe, expect, it } from 'vitest'
import { MAX_LENGTH, loadBank, validateQuotes } from '../scripts/validate-quotes.mjs'

type Q = Record<string, unknown>
const bank = loadBank() as Q[]
const mutated = (i: number, over: Q) => bank.map((x, n) => (n === i ? { ...x, ...over } : x))
const firstOf = (kind: string) => bank.findIndex((x) => x.kind === kind)

describe('the quote bank (runs in the build)', () => {
  it('is valid', () => { expect(validateQuotes(bank)).toEqual([]) })
  it('has the Pass 17 shape: 327 quotes, 244 original, 75 classic, 8 proverbs, 46 faith', () => {
    expect(bank).toHaveLength(327)
    expect(bank.filter((x) => x.kind === 'original')).toHaveLength(244)
    expect(bank.filter((x) => x.kind === 'classic')).toHaveLength(75)
    expect(bank.filter((x) => x.kind === 'proverb')).toHaveLength(8)
    expect(bank.filter((x) => x.faith)).toHaveLength(46)
  })
  it('holds back exactly the 10 classics still waiting for a wording check', () => {
    const held = bank.filter((x) => x.confidence === 'medium')
    expect(held).toHaveLength(10)
    expect(held.every((x) => x.kind === 'classic')).toBe(true)
  })
})

describe('the validator catches what it should', () => {
  const cases: [string, number, Q, RegExp][] = [
    ['a duplicate id', 1, { id: 'q001' }, /duplicate id/],
    ['a duplicate text, ignoring case and punctuation', 1, { text: String(bank[0].text).toUpperCase() }, /duplicate text/],
    ['an empty text', 0, { text: '  ' }, /text is empty/],
    ['a text that is too long', 0, { text: 'A'.repeat(MAX_LENGTH + 1) + '.' }, /over 160/],
    ['a text without an ending mark', 0, { text: 'No ending here' }, /should end/],
    ['straight quotes', 0, { text: 'It\'s "fine".' }, /curly/],
    ['an unknown tone', 0, { tone: ['spicy'] }, /tone must be/],
    ['an empty tone list', 0, { tone: [] }, /tone must be/],
    ['an unknown moment', 0, { moment: 'noon' }, /moment must be/],
    ['an unknown kind', 0, { kind: 'meme' }, /kind must be/],
    ['a missing faith flag', 0, { faith: undefined }, /faith must be/],
  ]
  it.each(cases)('%s', (_n, i, over, re) => { expect(validateQuotes(mutated(i, over)).join('\n')).toMatch(re) })
  it('an original line must have no author or source, and must be high confidence', () => {
    const i = firstOf('original')
    expect(validateQuotes(mutated(i, { author: 'Someone' })).join()).toMatch(/no author or source/)
    expect(validateQuotes(mutated(i, { confidence: 'medium' })).join()).toMatch(/always high confidence/)
  })
  it('a classic must have an author and a source', () => {
    const i = firstOf('classic')
    expect(validateQuotes(mutated(i, { author: null })).join()).toMatch(/needs an author/)
    expect(validateQuotes(mutated(i, { source: null })).join()).toMatch(/needs a source/)
  })
  it('a proverb is credited as a proverb and has no source', () => {
    const i = firstOf('proverb')
    expect(validateQuotes(mutated(i, { author: 'Benjamin Franklin' })).join()).toMatch(/credited as "Proverb"/)
    expect(validateQuotes(mutated(i, { source: 'Somewhere, 1900' })).join()).toMatch(/no source/)
  })
  it('rejects something that is not a list', () => { expect(validateQuotes({})).toEqual(['The bank is not a list.']) })
})
