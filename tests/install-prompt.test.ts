import { beforeEach, describe, expect, it } from 'vitest'
import { shouldOfferInstall, type InstallOfferInput } from '../src/lib/installPrompt'
import { claimSessionPrompt, resetSessionPromptForTests, sessionPromptFree } from '../src/lib/sessionPrompt'

const ok: InstallOfferInput = { mode: 'prompt', dismissed: false, sessionBusy: false, blocked: false }

describe('shouldOfferInstall', () => {
  it('offers when the browser has an install offer and nothing is in the way', () => {
    expect(shouldOfferInstall(ok)).toBe(true)
  })
  it('never offers when already installed', () => {
    expect(shouldOfferInstall({ ...ok, mode: 'installed' })).toBe(false)
  })
  it('waits for the iPhone guide, and stays quiet where there is no install offer', () => {
    expect(shouldOfferInstall({ ...ok, mode: 'ios' })).toBe(false)
    expect(shouldOfferInstall({ ...ok, mode: 'none' })).toBe(false)
  })
  it('respects the 30-day pause', () => {
    expect(shouldOfferInstall({ ...ok, dismissed: true })).toBe(false)
  })
  it('allows one interruption per session', () => {
    expect(shouldOfferInstall({ ...ok, sessionBusy: true })).toBe(false)
  })
  it('does not stack on another open sheet', () => {
    expect(shouldOfferInstall({ ...ok, blocked: true })).toBe(false)
  })
})

describe('session interruption', () => {
  beforeEach(() => resetSessionPromptForTests())
  it('is claimed by the first caller only', () => {
    expect(sessionPromptFree()).toBe(true)
    expect(claimSessionPrompt()).toBe(true)
    expect(sessionPromptFree()).toBe(false)
    expect(claimSessionPrompt()).toBe(false)
  })
})
