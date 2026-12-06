import { describe, expect, it } from 'vitest'
import { dayPart, getBackground, glow, seasonThemeOrFresh } from '../src/lib/backgrounds'
import { SEASON_TEMPLATES } from '../src/domain/habitsView'

describe('getBackground', () => {
  it('splits Today into dawn, day, dusk and night at the boundary hours', () => {
    const parts = [4, 5, 9, 10, 16, 17, 19, 20].map(dayPart)
    expect(parts).toEqual(['night', 'dawn', 'dawn', 'day', 'day', 'dusk', 'dusk', 'night'])
    const hours = [4, 5, 10, 17, 20]
    expect(new Set(hours.map((hour) => getBackground({ tab: 'today', hour }))).size).toBe(4)
  })

  it('gives each tab its own atmosphere, always scaled by --bgk', () => {
    const tabs = (['today', 'habits', 'progress', 'you'] as const).map((tab) => getBackground({ tab, hour: 12 }))
    expect(new Set(tabs).size).toBe(4)
    for (const t of tabs) expect(t).toContain('var(--bgk)')
  })

  it('is deterministic', () => {
    expect(getBackground({ tab: 'progress', hour: 3 })).toBe(getBackground({ tab: 'progress', hour: 15 }))
    expect(getBackground({ tab: 'today', hour: 12 })).toBe(getBackground({ tab: 'today', hour: 12 }))
  })

  it('uses a Season theme only on the Seasons list with an active season', () => {
    const plain = getBackground({ tab: 'habits', hour: 12 })
    expect(getBackground({ tab: 'habits', hour: 12, habitsView: 'habits', activeSeasonTheme: 'advent' })).toBe(plain)
    expect(getBackground({ tab: 'habits', hour: 12, habitsView: 'seasons', activeSeasonTheme: null })).toBe(plain)
    expect(getBackground({ tab: 'habits', hour: 12, habitsView: 'seasons', activeSeasonTheme: 'advent' })).not.toBe(plain)
    expect(getBackground({ tab: 'progress', hour: 12, habitsView: 'seasons', activeSeasonTheme: 'advent' })).not.toContain('#E0A83A')
  })

  it('adds the five star dots for Ramadan only', () => {
    const stars = (t: 'ramadan' | 'advent' | 'lent' | 'fresh') => (getBackground({ tab: 'habits', hour: 12, habitsView: 'seasons', activeSeasonTheme: t }).match(/rgba\(255,255,255/g) ?? []).length
    expect(stars('ramadan')).toBe(5)
    expect(stars('advent')).toBe(0)
  })

  it('falls back to fresh for an unknown theme', () => {
    expect(seasonThemeOrFresh('diwali')).toBe('fresh')
    expect(seasonThemeOrFresh(undefined)).toBe('fresh')
    const unknown = getBackground({ tab: 'habits', hour: 12, habitsView: 'seasons', activeSeasonTheme: 'diwali' as never })
    expect(unknown).toBe(getBackground({ tab: 'habits', hour: 12, habitsView: 'seasons', activeSeasonTheme: 'fresh' }))
  })

  it('glow uses the strengths it is given', () => {
    expect(glow('red', 'blue', 10, 5)).toContain('red calc(10% * var(--bgk))')
    expect(glow('red', 'blue', 10, 5)).toContain('blue calc(5% * var(--bgk))')
  })
})

describe('season templates', () => {
  it('carry the themes the design asks for', () => {
    const t = Object.fromEntries(SEASON_TEMPLATES.map((s) => [s.name, s.theme]))
    expect(t.Advent).toBe('advent')
    expect(t.Lent).toBe('lent')
    expect(t.Ramadan).toBe('ramadan')
    expect(t['Exam prep']).toBe('fresh')
  })
})
