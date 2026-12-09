import { beforeEach, describe, expect, it } from 'vitest'
import { choosePrompt, shouldOfferInstall, type InstallOfferInput } from '../src/lib/installPrompt'
import { claimSessionPrompt, resetSessionPromptForTests, sessionPromptFree } from '../src/lib/sessionPrompt'

const ok: InstallOfferInput = { mode: 'prompt', dismissed: false, sessionBusy: false, blocked: false }

describe('shouldOfferInstall', () => {
  it('offers when the browser has an install offer and nothing is in the way', () => {
    expect(shouldOfferInstall(ok)).toBe(true)
  })
  it('never offers when already installed', () => {
    expect(shouldOfferInstall({ ...ok, mode: 'installed' })).toBe(false)
  })
  it('offers the Add to Home Screen guide on iPhone and iPad, and stays quiet where there is no way to install', () => {
    expect(shouldOfferInstall({ ...ok, mode: 'ios' })).toBe(true)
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

describe('choosePrompt', () => {
  const base = { ...ok, standalone: false, notify: { permission: 'default' as const, configured: true, remindersOn: false, asked: false } }
  it('offers the install first', () => {
    expect(choosePrompt(base)).toBe('install')
    expect(choosePrompt({ ...base, mode: 'ios' })).toBe('install')
  })
  it('asks about reminders in the installed app', () => {
    expect(choosePrompt({ ...base, mode: 'installed', standalone: true })).toBe('notify')
  })
  it('does not ask about reminders in a browser tab', () => {
    expect(choosePrompt({ ...base, mode: 'none' })).toBeNull()
    expect(choosePrompt({ ...base, mode: 'installed', standalone: false })).toBeNull()
  })
  it('asks about reminders in the installed app even during the install pause', () => {
    expect(choosePrompt({ ...base, mode: 'installed', standalone: true, dismissed: true })).toBe('notify')
  })
  it('stays silent once reminders were asked about, are on, were refused, or cannot be delivered', () => {
    const app = { ...base, mode: 'installed' as const, standalone: true }
    expect(choosePrompt({ ...app, notify: { ...app.notify, asked: true } })).toBeNull()
    expect(choosePrompt({ ...app, notify: { ...app.notify, remindersOn: true } })).toBeNull()
    expect(choosePrompt({ ...app, notify: { ...app.notify, permission: 'denied' } })).toBeNull()
    expect(choosePrompt({ ...app, notify: { ...app.notify, permission: 'granted' } })).toBeNull()
    expect(choosePrompt({ ...app, notify: { ...app.notify, permission: 'unsupported' } })).toBeNull()
    expect(choosePrompt({ ...app, notify: { ...app.notify, configured: false } })).toBeNull()
  })
  it('never interrupts twice in a session, or on top of another sheet', () => {
    expect(choosePrompt({ ...base, sessionBusy: true })).toBeNull()
    expect(choosePrompt({ ...base, mode: 'installed', standalone: true, blocked: true })).toBeNull()
  })
})
