// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from '../src/app/AppShell'
import { resetSessionPromptForTests } from '../src/lib/sessionPrompt'
import { challengePrompt } from '../src/domain/reflectPrompts'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { challenge, dataWith, doneLogs, habit, span } from './helpers'

const RECT = { top: 300, left: 20, width: 200, height: 56, right: 220, bottom: 356, x: 20, y: 300, toJSON: () => ({}) }
const ZERO = { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }
const badge = () => screen.queryByRole('dialog', { name: 'New badge' })

/** A finished setup, a finished 7-day challenge whose close-out has not been seen, and badges that nothing has celebrated yet. */
async function seed() {
  const db = new TelosDB()
  const base = dataWith({
    habits: [habit({ id: 'w', name: 'Water' })],
    logs: doneLogs('w', ...span('2026-11-30', '2026-12-06')),
    challenges: [challenge({ id: 'c1', name: 'Seven days', length: 7, habitIds: ['w'], startsAt: '2026-11-30', completedAt: '2026-12-06' })],
  })
  await replaceAll(db, { ...base, settings: { ...base.settings, onboarded: true, rewards: { badgesSeen: [], levelSeen: 0 } } })
  db.close()
}
beforeEach(async () => {
  resetSessionPromptForTests()
  await new TelosDB().delete()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return (this.hasAttribute('data-tour') ? RECT : ZERO) as DOMRect })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('a reflection opened from the challenge close-out, inside the app', () => {
  it('keeps badge ceremonies waiting while it is open, and lets them through once it closes', async () => {
    await seed()
    render(<AppShell />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reflect on this challenge' }, { timeout: 6000 }))
    expect(await screen.findByRole('dialog', { name: challengePrompt.title })).toBeTruthy()
    // Longer than the ceremony's own wait: without the block it would already be on top of the writing.
    await new Promise((r) => setTimeout(r, 3200))
    expect(badge()).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: challengePrompt.title })).toBeNull())
    expect(await screen.findByRole('dialog', { name: 'New badge' }, { timeout: 6000 })).toBeTruthy()
  }, 30000)

  it('saved words are on the device, and the close-out does not come back', async () => {
    await seed()
    render(<AppShell />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reflect on this challenge' }, { timeout: 6000 }))
    await screen.findByRole('dialog', { name: challengePrompt.title })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'I need a plan for hard days.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(async () => { const db = new TelosDB(); const d = await loadAll(db); db.close(); expect(d.reflections).toHaveLength(1); expect(d.reflections[0]).toMatchObject({ date: '2026-12-06', promptId: 'challenge-learned', text: 'I need a plan for hard days.' }); expect(d.challenges[0].closeoutSeenAt).toBeTruthy() })
    expect(screen.queryByRole('dialog', { name: 'Challenge complete' })).toBeNull()
  }, 20000)
})
