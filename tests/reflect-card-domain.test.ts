import { describe, expect, it } from 'vitest'
import { DAY_PROMPT_IDS, dayPromptId } from '../src/domain/reflectMoments'
import { DAY_PROMPTS, dayPrompt } from '../src/domain/reflectPrompts'
import { cardPriority, chooseCards, type CardId } from '../src/domain/highlights'
import { dayPart } from '../src/domain/dayPart'
import { span } from './helpers'

describe('the day prompt id', () => {
  it('names exactly the day prompts, in order', () => {
    expect([...DAY_PROMPT_IDS]).toEqual(DAY_PROMPTS.map((p) => p.id))
  })
  it('agrees with dayPrompt for every day across 60 days, and across a year boundary', () => {
    for (const d of [...span('2026-11-15', '2027-01-13')]) expect(dayPrompt(d).id, d).toBe(dayPromptId(d))
  })
  it('takes turns: three days in a row give three different questions', () => {
    expect(new Set(['2026-12-07', '2026-12-08', '2026-12-09'].map(dayPromptId)).size).toBe(3)
  })
})

describe('where the evening reflection card sits', () => {
  const all: CardId[] = ['season', 'challenge', 'insight', 'yesterday', 'recap', 'badge', 'spotlight', 'reflect']
  const ctx = (hour: number, weekDay = 3) => ({ part: dayPart(hour), weekDay })
  it('leads Season and Challenge in the evening, but not a Monday recap', () => {
    expect(cardPriority('reflect', ctx(19))).toBeGreaterThan(cardPriority('season', ctx(19)))
    expect(cardPriority('reflect', ctx(19))).toBeGreaterThan(cardPriority('challenge', ctx(19)))
    expect(cardPriority('recap', ctx(19, 0))).toBeGreaterThan(cardPriority('reflect', ctx(19, 0)))
    expect(chooseCards(all, ctx(19))[0]).toBe('reflect')
    expect(chooseCards(all, ctx(19, 0))[0]).toBe('recap')
  })
  it('gets no lift before the evening', () => {
    expect(cardPriority('reflect', ctx(9))).toBe(cardPriority('reflect', ctx(13)))
    expect(cardPriority('reflect', ctx(19))).toBe(cardPriority('reflect', ctx(13)) + 45)
  })
  it('never lets the strip pass the cap, even with all eight cards', () => {
    expect(chooseCards(all, ctx(19))).toHaveLength(4)
  })
})
