import { MAX_STARTERS, STARTERS } from '../src/domain/starters'
import {
  DRAFT_KEY, INTENTION_MAX, NAME_MAX, emptyDraft, parseDraft, serializeDraft, setPickTime, stepNumbers, stepsFor, toStarterPicks, toggleArea, togglePick,
} from '../src/app/onboarding/flow'

const bodyIds = STARTERS.filter((s) => s.area === 'body').map((s) => s.id)

describe('steps', () => {
  it('starts at Welcome on a first run and at Areas on a replay', () => {
    expect(stepsFor(emptyDraft(), 'first')).toEqual(['welcome', 'areas', 'name', 'intention', 'ready'])
    expect(stepsFor(emptyDraft(), 'replay')).toEqual(['areas', 'name', 'intention', 'ready'])
  })
  it('adds Starters only once an area is chosen', () => {
    const d = toggleArea(emptyDraft(), 'body')
    expect(stepsFor(d, 'first')).toEqual(['welcome', 'areas', 'starters', 'name', 'intention', 'ready'])
  })
  it('numbers every step except Welcome', () => {
    const steps = stepsFor(toggleArea(emptyDraft(), 'body'), 'first')
    expect(stepNumbers(steps, 'welcome')).toBeNull()
    expect(stepNumbers(steps, 'areas')).toEqual({ n: 1, total: 4 })
    expect(stepNumbers(steps, 'intention')).toEqual({ n: 4, total: 4 })
    expect(stepNumbers(stepsFor(emptyDraft(), 'first'), 'name')).toEqual({ n: 2, total: 3 })
  })
})

describe('choices', () => {
  it('unticking an area drops the starters picked from it', () => {
    let d = toggleArea(toggleArea(emptyDraft(), 'body'), 'mind')
    d = togglePick(togglePick(d, bodyIds[0]), 'mind-breaths')
    d = toggleArea(d, 'body')
    expect(d.areas).toEqual(['mind'])
    expect(d.picks.map((p) => p.id)).toEqual(['mind-breaths'])
  })
  it('picks and unpicks, and stops at the cap without changing anything', () => {
    let d = toggleArea(emptyDraft(), 'body')
    for (const id of bodyIds) d = togglePick(d, id)
    expect(d.picks).toHaveLength(MAX_STARTERS)
    const extra = togglePick(d, 'mind-breaths')
    expect(extra).toBe(d)
    d = togglePick(d, bodyIds[0])
    expect(d.picks).toHaveLength(MAX_STARTERS - 1)
  })
  it('ignores an id that is not a starter', () => {
    const d = emptyDraft()
    expect(togglePick(d, 'nope')).toBe(d)
  })
  it('starts each pick at Anytime and lets the time change', () => {
    let d = togglePick(toggleArea(emptyDraft(), 'body'), bodyIds[0])
    expect(d.picks[0].timeOfDay).toBe('anytime')
    d = setPickTime(d, bodyIds[0], 'evening')
    expect(toStarterPicks(d)).toEqual([{ starter: STARTERS.find((s) => s.id === bodyIds[0]), timeOfDay: 'evening' }])
  })
})

describe('draft', () => {
  const sample = () => {
    let d = toggleArea(emptyDraft(), 'body')
    d = setPickTime(togglePick(d, bodyIds[0]), bodyIds[0], 'morning')
    return { ...d, name: 'Ada', intention: 'Be steady' }
  }
  it('round-trips a draft and its step', () => {
    expect(parseDraft(serializeDraft(sample(), 'name'))).toEqual({ draft: sample(), step: 'name' })
  })
  it('returns null for nothing, garbage or another version', () => {
    for (const bad of [null, '', 'nope', '[]', '{"v":2}', 'null']) expect(parseDraft(bad)).toBeNull()
  })
  it('drops unknown areas, unknown or duplicate picks, picks from unticked areas and bad times', () => {
    const text = JSON.stringify({ v: 1, step: 'starters', areas: ['body', 'nope', 'body'], name: 'A', intention: '',
      picks: [{ id: bodyIds[0], timeOfDay: 'noon' }, { id: bodyIds[0], timeOfDay: 'evening' }, { id: 'ghost', timeOfDay: 'morning' }, { id: 'mind-breaths', timeOfDay: 'morning' }, 7, null] })
    const r = parseDraft(text)!
    expect(r.draft.areas).toEqual(['body'])
    expect(r.draft.picks).toEqual([{ id: bodyIds[0], timeOfDay: 'anytime' }])
  })
  it('caps picks, name and intention, and falls back to Welcome for an unknown step', () => {
    const picks = bodyIds.map((id) => ({ id, timeOfDay: 'anytime' }))
    const text = JSON.stringify({ v: 1, step: 'zzz', areas: ['body', 'mind'], picks: [...picks, { id: 'mind-breaths', timeOfDay: 'anytime' }], name: 'N'.repeat(99), intention: 'I'.repeat(999) })
    const r = parseDraft(text)!
    expect(r.draft.picks).toHaveLength(MAX_STARTERS)
    expect(r.draft.name).toHaveLength(NAME_MAX)
    expect(r.draft.intention).toHaveLength(INTENTION_MAX)
    expect(r.step).toBe('welcome')
  })
  it('uses a stable storage key', () => { expect(DRAFT_KEY).toBe('telos.onboardingDraft') })
})
