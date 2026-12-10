import { afterEach, describe, expect, it, vi } from 'vitest'
import { LEGACY_HINT_KEY, NAME_PROMPT_KEY, markNamePromptSeen, shouldShowNamePrompt, showIntentionOn } from '../src/lib/firstRun'
import { TOUR_KEY } from '../src/lib/tour'
import { DEVICE_KEYS } from '../src/state/store'
import { addDays } from '../src/domain/dates'

afterEach(() => localStorage.clear())

describe('first-run moments without storage', () => {
  it('survive storage being unavailable without throwing', () => {
    const blocked = () => { throw new Error('blocked') }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked })
    try {
      expect(() => markNamePromptSeen()).not.toThrow()
      expect(shouldShowNamePrompt('')).toBe(false)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('name prompt on You', () => {
  it('shows only with no name, and only once', () => {
    expect(shouldShowNamePrompt('')).toBe(true)
    expect(shouldShowNamePrompt('   ')).toBe(true)
    expect(shouldShowNamePrompt('Ada')).toBe(false)
    markNamePromptSeen()
    expect(shouldShowNamePrompt('')).toBe(false)
  })
})

describe('intention frequency', () => {
  it('shows on exactly one day in three, steadily', () => {
    let shown = 0
    for (let i = 0, d = '2026-12-01'; i < 30; i++, d = addDays(d, 1)) if (showIntentionOn(d)) shown++
    expect(shown).toBe(10)
  })
  it('never shows two days running and is stable within a day', () => {
    for (let i = 0, d = '2026-12-01'; i < 60; i++, d = addDays(d, 1)) {
      expect(showIntentionOn(d)).toBe(showIntentionOn(d))
      expect(showIntentionOn(d) && showIntentionOn(addDays(d, 1))).toBe(false)
    }
  })
  it('rejects a malformed day', () => { expect(showIntentionOn('nope')).toBe(false) })
})

describe('Erase clears the first-run keys', () => {
  it('lists them as device keys', () => {
    expect(DEVICE_KEYS).toContain(TOUR_KEY)
    expect(DEVICE_KEYS).toContain(LEGACY_HINT_KEY)
    expect(DEVICE_KEYS).toContain(NAME_PROMPT_KEY)
  })
})
