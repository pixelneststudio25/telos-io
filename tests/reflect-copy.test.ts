import { DAY_PROMPTS, PROMPTS, challengePrompt, dayPrompt, promptById, promptTitle, reflectionFor, seasonPrompt, weekPrompt } from '../src/domain/reflectPrompts'
import { CHALLENGE_PROMPT_ID, SEASON_PROMPT_ID, WEEK_PROMPT_IDS, weekPromptId } from '../src/domain/reflectMoments'
import type { Reflection } from '../src/domain/types'

describe('reflection prompts', () => {
  it('has unique prompt ids and 2 to 4 chips each, with unique chip ids', () => {
    expect(new Set(PROMPTS.map((p) => p.id)).size).toBe(PROMPTS.length)
    for (const p of PROMPTS) {
      expect(p.chips.length, p.id).toBeGreaterThanOrEqual(2)
      expect(p.chips.length, p.id).toBeLessThanOrEqual(4)
      expect(new Set(p.chips.map((c) => c.id)).size, p.id).toBe(p.chips.length)
      expect(p.title.trim(), p.id).toBeTruthy()
    }
  })
  it('covers the day, week, challenge and season moments', () => {
    expect([...new Set(PROMPTS.map((p) => p.moment))].sort()).toEqual(['challenge', 'day', 'season', 'week'])
    expect(DAY_PROMPTS.length).toBe(3)
  })
  it('keeps every chip short enough to fit many in 500 characters', () => {
    for (const p of PROMPTS) for (const c of p.chips) expect(c.label.length, c.id).toBeLessThanOrEqual(40)
  })
  it('picks one day prompt per date, the same all day, and rotates through all of them', () => {
    expect(dayPrompt('2026-12-15')).toBe(dayPrompt('2026-12-15'))
    const three = ['2026-12-15', '2026-12-16', '2026-12-17'].map((d) => dayPrompt(d).id)
    expect(new Set(three).size).toBe(3)
    expect(dayPrompt('2026-12-18').id).toBe(dayPrompt('2026-12-15').id)
    for (const d of ['2026-12-15', '2027-01-01', '1999-12-31']) expect(dayPrompt(d).moment).toBe('day')
  })
  it('names a prompt it does not know "Reflection" and has no entry for it', () => {
    expect(promptTitle('from-the-future')).toBe('Reflection')
    expect(promptById('from-the-future')).toBeUndefined()
    expect(promptTitle('day-helped')).toBe('What helped you today?')
  })
})

describe('the week, challenge and season prompts', () => {
  it('the two week prompts take turns, one a week, decided only by the week’s first day', () => {
    const a = weekPrompt('2026-11-30'), b = weekPrompt('2026-12-07'), c = weekPrompt('2026-12-14')
    expect(a.moment).toBe('week')
    expect(a.id).not.toBe(b.id)
    expect(c.id).toBe(a.id)
    expect(weekPrompt('2026-11-30').id).toBe(a.id)
    expect(new Set(['2026-11-30', '2026-12-07'].map((d) => weekPrompt(d).id))).toEqual(new Set(PROMPTS.filter((p) => p.moment === 'week').map((p) => p.id)))
  })
  it('there is one challenge prompt and one season prompt', () => {
    expect(challengePrompt.id).toBe('challenge-learned')
    expect(seasonPrompt.id).toBe('season-carry')
  })
})

describe('reflectionFor', () => {
  const r = (p: Partial<Reflection> = {}): Reflection => ({ id: 'r1', date: '2026-12-06', promptId: 'week-worked', chips: [], text: 'x', createdAt: 'a', updatedAt: 'a', ...p })
  it('finds the live answer for that date and prompt, and nothing else', () => {
    const list = [r(), r({ id: 'r2', date: '2026-12-05' }), r({ id: 'r3', promptId: 'week-change' }), r({ id: 'r4', deletedAt: 'z', text: '' })]
    expect(reflectionFor(list, '2026-12-06', 'week-worked')?.id).toBe('r1')
    expect(reflectionFor(list, '2026-12-04', 'week-worked')).toBeUndefined()
    expect(reflectionFor([r({ deletedAt: 'z', text: '' })], '2026-12-06', 'week-worked')).toBeUndefined()
  })
})

describe('the small always-loaded module stays in step with the prompt words', () => {
  it('names real prompts for the right moments', () => {
    expect(promptById(CHALLENGE_PROMPT_ID)?.moment).toBe('challenge')
    expect(promptById(SEASON_PROMPT_ID)?.moment).toBe('season')
    expect([...WEEK_PROMPT_IDS].sort()).toEqual(PROMPTS.filter((p) => p.moment === 'week').map((p) => p.id).sort())
  })
  it('weekPromptId and weekPrompt agree', () => {
    for (const d of ['2026-11-30', '2026-12-07']) expect(weekPrompt(d).id).toBe(weekPromptId(d))
  })
})
