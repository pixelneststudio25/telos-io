// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from '../src/app/AppShell'
import { INSTALL_DISMISS_KEY, resetInstallForTests, startInstallCapture } from '../src/lib/install'
import { resetSessionPromptForTests, sessionPromptFree } from '../src/lib/sessionPrompt'
import { startTour } from '../src/lib/tour'
import { markNewsSeen } from '../src/lib/whatsNewSeen'
import type { Settings } from '../src/domain/types'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { dataWith, doneLogs, habit } from './helpers'

const RECT = { top: 300, left: 20, width: 200, height: 56, right: 220, bottom: 356, x: 20, y: 300, toJSON: () => ({}) }
const ZERO = { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }

/** A device that finished setup, holding one perfect day (1 December) that has not been celebrated yet. */
async function seed(settings: Partial<Settings> = {}) {
  const db = new TelosDB()
  const base = dataWith({ habits: [habit({ id: 'w', name: 'Water' })], logs: doneLogs('w', '2026-12-01') })
  await replaceAll(db, { ...base, settings: { ...base.settings, onboarded: true, rewards: { badgesSeen: [], levelSeen: 0 }, ...settings } })
  db.close()
}
const stored = async () => { const db = new TelosDB(); const d = await loadAll(db); db.close(); return d.settings.rewards }
const dialog = () => screen.queryByRole('dialog', { name: 'New badge' })

beforeEach(async () => {
  markNewsSeen() // this file is about badges, not the What’s new pop-up
  resetSessionPromptForTests()
  await new TelosDB().delete()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return (this.hasAttribute('data-tour') ? RECT : ZERO) as DOMRect })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('the badge ceremony inside the app', () => {
  it('celebrates a badge that is waiting when the app opens, once, and never again', async () => {
    await seed()
    const first = render(<AppShell />)
    expect(await screen.findByRole('dialog', { name: 'New badge' }, { timeout: 6000 })).toBeTruthy()
    expect(screen.getByTestId('ceremony-title').textContent).toBe('First perfect day')
    // It is marked as seen the moment it appears, so closing the app mid-sheet cannot replay it.
    await waitFor(async () => expect((await stored())?.badgesSeen).toContain('first-perfect-day'))
    fireEvent.click(screen.getByRole('button', { name: 'Nice' }))
    await waitFor(() => expect(dialog()).toBeNull())
    first.unmount()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    await new Promise((r) => setTimeout(r, 2600))
    expect(dialog()).toBeNull()
  }, 20000)

  it('does not use up the session: the install offer and the tour are not blocked by it', async () => {
    await seed()
    render(<AppShell />)
    await screen.findByRole('dialog', { name: 'New badge' }, { timeout: 6000 })
    expect(sessionPromptFree()).toBe(true)
  }, 15000)

  it('See all badges closes it and opens Progress', async () => {
    await seed()
    render(<AppShell />)
    fireEvent.click(await screen.findByRole('button', { name: 'See all badges' }, { timeout: 6000 }))
    expect(await screen.findByRole('heading', { name: 'Progress' }, { timeout: 5000 })).toBeTruthy()
    await waitFor(() => expect(dialog()).toBeNull())
  }, 15000)

  it('shows nothing in Quiet reward style and still marks the badge as seen', async () => {
    await seed({ reward: 'quiet' })
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    await waitFor(async () => expect((await stored())?.badgesSeen).toContain('first-perfect-day'), { timeout: 6000 })
    expect(dialog()).toBeNull()
  }, 15000)

  it('waits while a tour mark is on screen, and does not mark anything as seen meanwhile', async () => {
    await seed(); startTour()
    render(<AppShell />)
    await screen.findByRole('heading', { name: 'Your day starts here' }, { timeout: 6000 })
    await new Promise((r) => setTimeout(r, 2600))
    expect(dialog()).toBeNull()
    expect((await stored())?.badgesSeen).toEqual([])
  }, 20000)

  it('never celebrates what an existing account already held before it had markers', async () => {
    const db = new TelosDB()
    const base = dataWith({ habits: [habit({ id: 'w', name: 'Water' })], logs: doneLogs('w', '2026-12-01') })
    await replaceAll(db, { ...base, settings: { ...base.settings, onboarded: true } }) // no markers, like an account from before Pass 9
    db.close()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    await new Promise((r) => setTimeout(r, 2600))
    expect(dialog()).toBeNull()
    expect((await stored())?.badgesSeen).toContain('first-perfect-day')
  }, 20000)
})

describe('the badge ceremony and the install offer', () => {
  let stop = () => {}
  beforeEach(() => {
    localStorage.removeItem(INSTALL_DISMISS_KEY); resetInstallForTests(); stop = startInstallCapture(window)
    // The browser has offered to install, so a completion would normally bring up the install sheet.
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>
    e.prompt = async () => {}; e.userChoice = new Promise(() => {})
    window.dispatchEvent(e)
  })
  afterEach(() => stop())

  it('a completion that lands on a waiting badge gets the ceremony, the install offer yields and keeps the session', async () => {
    const db = new TelosDB()
    const base = dataWith({ habits: [habit({ id: 'w', name: 'Water' }), habit({ id: 'r', name: 'Read', order: 1 })], logs: [...doneLogs('w', '2026-12-01'), ...doneLogs('r', '2026-12-01')] })
    await replaceAll(db, { ...base, settings: { ...base.settings, onboarded: true, rewards: { badgesSeen: [], levelSeen: 0 } } })
    db.close()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Water done' }))
    expect(await screen.findByRole('dialog', { name: 'New badge' }, { timeout: 6000 })).toBeTruthy()
    expect(screen.queryByTestId('install-prompt')).toBeNull()
    expect(sessionPromptFree()).toBe(true)
  }, 20000)
})
