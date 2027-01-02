// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from '../src/app/AppShell'
import { derivedBadges } from '../src/domain/badges'
import { toKey } from '../src/domain/dates'
import type { Settings } from '../src/domain/types'
import { resetSessionPromptForTests, sessionPromptFree } from '../src/lib/sessionPrompt'
import { startTour } from '../src/lib/tour'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { dataWith, doneLogs, habit, span } from './helpers'

const RECT = { top: 300, left: 20, width: 200, height: 56, right: 220, bottom: 356, x: 20, y: 300, toJSON: () => ({}) }
const ZERO = { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }

/**
 * A device that finished setup and holds ten completed days (level 1 reached) that have not been celebrated yet.
 * `badges: 'seen'` marks every badge those days earned as already shown, so only the level is waiting.
 */
async function seed(settings: Partial<Settings> = {}, badges: 'seen' | 'waiting' = 'seen') {
  const db = new TelosDB()
  const base = dataWith({ habits: [habit({ id: 'w', name: 'Water' })], logs: doneLogs('w', ...span('2026-11-01', '2026-11-10')) })
  const earned = derivedBadges(base, toKey(new Date())).earned.map((b) => b.id)
  await replaceAll(db, { ...base, settings: { ...base.settings, onboarded: true, reward: 'full', rewards: { badgesSeen: badges === 'seen' ? earned : [], levelSeen: 0 }, ...settings } })
  db.close()
}
const stored = async () => { const db = new TelosDB(); const d = await loadAll(db); db.close(); return d.settings.rewards }
const pill = () => screen.queryByTestId('level-up')

beforeEach(async () => {
  resetSessionPromptForTests()
  await new TelosDB().delete()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return (this.hasAttribute('data-tour') ? RECT : ZERO) as DOMRect })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('the level-up pill inside the app', () => {
  it('rolls in on Full when a new level is waiting, marks it seen, and does not use up the session', async () => {
    await seed()
    render(<AppShell />)
    const el = await screen.findByTestId('level-up', {}, { timeout: 6000 })
    await waitFor(() => expect(el.textContent).toContain('Level 1'))
    await waitFor(async () => expect((await stored())?.levelSeen).toBe(1))
    expect(sessionPromptFree()).toBe(true)
  }, 15000)

  it('never shows again after a reload', async () => {
    await seed()
    const first = render(<AppShell />)
    await screen.findByTestId('level-up', {}, { timeout: 6000 })
    await waitFor(async () => expect((await stored())?.levelSeen).toBe(1))
    first.unmount()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    await new Promise((r) => setTimeout(r, 2600))
    expect(pill()).toBeNull()
  }, 20000)

  it('shows it in balanced reward style too', async () => {
    await seed({ reward: 'balanced' })
    render(<AppShell />)
    expect(await screen.findByTestId('level-up', {}, { timeout: 6000 })).toBeTruthy()
  }, 15000)

  it.each(['quiet'] as const)('shows nothing in %s reward style, and still marks the level as seen', async (reward) => {
    await seed({ reward })
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    await waitFor(async () => expect((await stored())?.levelSeen).toBe(1), { timeout: 6000 })
    expect(pill()).toBeNull()
  }, 15000)

  it('puts the badge sheet first and the pill after it, never both at once', async () => {
    await seed({}, 'waiting')
    render(<AppShell />)
    await screen.findByRole('dialog', { name: 'New badge' }, { timeout: 6000 })
    expect(pill()).toBeNull()
    expect((await stored())?.levelSeen).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Nice' }))
    expect(await screen.findByTestId('level-up', {}, { timeout: 6000 })).toBeTruthy()
    await waitFor(async () => expect((await stored())?.levelSeen).toBe(1))
  }, 25000)

  it('waits while a tour mark is on screen, and marks nothing meanwhile', async () => {
    await seed(); startTour()
    render(<AppShell />)
    await screen.findByRole('heading', { name: 'Your day starts here' }, { timeout: 6000 })
    await new Promise((r) => setTimeout(r, 2600))
    expect(pill()).toBeNull()
    expect((await stored())?.levelSeen).toBe(0)
  }, 20000)

  it('does not celebrate a level an existing account already held before it had markers', async () => {
    const db = new TelosDB()
    const base = dataWith({ habits: [habit({ id: 'w', name: 'Water' })], logs: doneLogs('w', ...span('2026-11-01', '2026-11-10')) })
    await replaceAll(db, { ...base, settings: { ...base.settings, onboarded: true, reward: 'full' } }) // no markers
    db.close()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    await new Promise((r) => setTimeout(r, 2600))
    expect(pill()).toBeNull()
    expect((await stored())?.levelSeen).toBe(1)
  }, 20000)

  it('shows the level on Progress', async () => {
    await seed({ reward: 'balanced' })
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: 'Progress' }))
    expect((await screen.findByTestId('level-chip', {}, { timeout: 5000 })).textContent).toBe('Level1')
  }, 15000)
})
