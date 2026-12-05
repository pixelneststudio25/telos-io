import { HABIT_ICON_NAMES } from '../src/icons'
import { isOnboarded } from '../src/domain/onboarding'
import { AREAS, MAX_STARTERS, STARTERS, buildHabits, startersFor } from '../src/domain/starters'
import { HABIT_PALETTE } from '../src/domain/palette'
import { dataWith, doneLogs, habit } from './helpers'

describe('isOnboarded', () => {
  it('trusts a saved flag over everything else', () => {
    expect(isOnboarded(dataWith({ settings: { ...dataWith().settings, onboarded: true } }))).toBe(true)
    expect(isOnboarded(dataWith({ habits: [habit()], settings: { ...dataWith().settings, onboarded: false } }))).toBe(false)
  })
  it('treats existing habits or history, with no flag, as already set up', () => {
    expect(isOnboarded(dataWith({ habits: [habit()] }))).toBe(true)
    expect(isOnboarded(dataWith({ logs: doneLogs('gone', '2026-12-01') }))).toBe(true)
  })
  it('shows setup to a brand-new install', () => {
    expect(isOnboarded(dataWith())).toBe(false)
  })
})

describe('starter catalog', () => {
  it('gives every area at least three starters, one of them quick', () => {
    for (const a of AREAS) {
      const list = startersFor(a.id)
      expect(list.length).toBeGreaterThanOrEqual(3)
      expect(list.some((x) => x.quick)).toBe(true)
    }
  })
  it('has unique ids and names, valid icons, and only done or count types', () => {
    expect(new Set(STARTERS.map((x) => x.id)).size).toBe(STARTERS.length)
    expect(new Set(STARTERS.map((x) => x.name)).size).toBe(STARTERS.length)
    for (const x of STARTERS) {
      expect(HABIT_ICON_NAMES as readonly string[]).toContain(x.icon)
      expect(['done', 'count']).toContain(x.type)
      expect(x.name.length).toBeGreaterThan(0)
      expect(x.name.length).toBeLessThanOrEqual(60)
      if (x.type === 'count') expect(x.goal).toBeGreaterThan(1)
    }
  })
  it('only references areas that exist', () => {
    const ids = new Set(AREAS.map((a) => a.id))
    for (const x of STARTERS) expect(ids.has(x.area)).toBe(true)
  })
  it('caps a setup at five', () => { expect(MAX_STARTERS).toBe(5) })
})

describe('buildHabits', () => {
  let n = 0
  const id = () => `id-${n++}`
  const pick = (i: number, timeOfDay: 'anytime' | 'morning' = 'anytime') => ({ starter: STARTERS[i], timeOfDay })

  it('creates habits today with no history, streak setup or reminder', () => {
    const [h] = buildHabits([pick(0)], '2026-12-06', id)
    expect(h).toMatchObject({ name: STARTERS[0].name, createdAt: '2026-12-06', timeOfDay: 'anytime', days: [0, 1, 2, 3, 4, 5, 6], trackStreak: true, allowedMisses: 0, order: 0 })
    expect(h.reminder).toBeUndefined()
    expect(h.weeklyTarget).toBeUndefined()
  })
  it('carries the chosen time of day and the count goal', () => {
    const water = STARTERS.find((x) => x.type === 'count')!
    const [h] = buildHabits([{ starter: water, timeOfDay: 'morning' }], '2026-12-06', id)
    expect(h).toMatchObject({ type: 'count', goal: water.goal, timeOfDay: 'morning' })
  })
  it('gives each habit its own id and walks the palette so neighbours differ', () => {
    const hs = buildHabits([pick(0), pick(1), pick(2)], '2026-12-06', id)
    expect(new Set(hs.map((h) => h.id)).size).toBe(3)
    expect(hs.map((h) => h.hue)).toEqual([HABIT_PALETTE[0], HABIT_PALETTE[1], HABIT_PALETTE[2]])
    expect(hs.map((h) => h.order)).toEqual([0, 1, 2])
  })
})
