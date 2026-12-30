// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { markNewsSeen } from '../src/lib/whatsNewSeen'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INSTALL_DISMISS_KEY, resetInstallForTests, startInstallCapture } from '../src/lib/install'
import { AppShell } from '../src/app/AppShell'
import { resetSessionPromptForTests, sessionPromptFree } from '../src/lib/sessionPrompt'
import { TOUR_KEY, completeTourStep, readTour, startTour } from '../src/lib/tour'
import { TelosDB, replaceAll } from '../src/state/db'
import { dataWith, habit } from './helpers'

const RECT = { top: 300, left: 20, width: 200, height: 56, right: 220, bottom: 356, x: 20, y: 300, toJSON: () => ({}) }
const ZERO = { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }

/** A device that finished setup earlier, with one habit to do. */
async function seed(extra: { habits?: ReturnType<typeof habit>[] } = {}) {
  const db = new TelosDB()
  const base = dataWith({ habits: extra.habits ?? [habit({ id: 'w', name: 'Water' })] })
  await replaceAll(db, { ...base, settings: { ...base.settings, onboarded: true } })
  db.close()
}

beforeEach(async () => {
  resetSessionPromptForTests()
  await new TelosDB().delete()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return (this.hasAttribute('data-tour') ? RECT : ZERO) as DOMRect })
  markNewsSeen() // not about the What’s new pop-up
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('the app tour inside the app', () => {
  it('shows the first mark on Today after setup, and the install offer has to wait', async () => {
    await seed(); startTour()
    render(<AppShell />)
    expect(await screen.findByRole('heading', { name: 'Tap the circle' }, { timeout: 5000 })).toBeTruthy()
    // It points at the real habit row.
    expect(document.querySelector('[data-tour="complete"]')?.getAttribute('data-habit')).toBe('w')
    expect(sessionPromptFree()).toBe(false)
  })
  it('does not run for someone who never started a tour (people who already use Telos)', async () => {
    await seed()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    await new Promise((r) => setTimeout(r, 900))
    expect(screen.queryByTestId('tour-card')).toBeNull()
    expect(sessionPromptFree()).toBe(true)
  })
  it('moves on to Add after the first habit is done', async () => {
    await seed(); startTour()
    render(<AppShell />)
    await screen.findByRole('heading', { name: 'Tap the circle' }, { timeout: 5000 })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Water done' }))
    await waitFor(() => expect(readTour()?.done).toEqual(['complete']))
    // The first completion on a one-habit day is also a first perfect day: that sheet comes first, and the tour never covers a sheet.
    fireEvent.click(await screen.findByRole('button', { name: 'Nice' }, { timeout: 9000 }))
    expect(await screen.findByRole('heading', { name: 'Add anything else' }, { timeout: 5000 })).toBeTruthy()
  }, 20000)
  it('Replay tour in About starts it again from Today', async () => {
    await seed()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    expect(localStorage.getItem(TOUR_KEY)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'You' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Replay tour' }))
    expect(readTour()).toEqual({ active: true, done: [], replay: true })
    expect(await screen.findByRole('heading', { name: 'Tap the circle' }, { timeout: 5000 })).toBeTruthy()
  }, 15000)
  it('Skip tour ends it and it stays gone after a reload', async () => {
    await seed(); startTour()
    const first = render(<AppShell />)
    fireEvent.click(await screen.findByRole('button', { name: 'Skip tour' }, { timeout: 5000 }))
    await waitFor(() => expect(screen.queryByTestId('tour-card')).toBeNull())
    expect(readTour()?.active).toBe(false)
    first.unmount()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    await new Promise((r) => setTimeout(r, 900))
    expect(screen.queryByTestId('tour-card')).toBeNull()
  }, 15000)
})

describe('the app tour and the install offer', () => {
  let stop = () => {}
  beforeEach(() => {
    localStorage.removeItem(INSTALL_DISMISS_KEY); resetInstallForTests(); stop = startInstallCapture(window)
    // The browser has offered to install, so a completion would normally bring up the install sheet.
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>
    e.prompt = async () => {}; e.userChoice = new Promise(() => {})
    window.dispatchEvent(e)
  })
  afterEach(() => stop())
  const twoHabits = () => seed({ habits: [habit({ id: 'w', name: 'Water' }), habit({ id: 'r', name: 'Read', order: 1 })] })

  it('control: with no tour running, a completion brings up the install offer', async () => {
    await twoHabits()
    render(<AppShell />)
    await screen.findByText('Water', {}, { timeout: 5000 })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Water done' }))
    expect(await screen.findByTestId('install-prompt', {}, { timeout: 4000 })).toBeTruthy()
  }, 15000)

  it('a mark that is on screen holds the install offer back, and the offer does not claim the session', async () => {
    await twoHabits(); startTour(); completeTourStep('complete')
    render(<AppShell />)
    await screen.findByRole('heading', { name: 'Add anything else' }, { timeout: 5000 })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Water done' }))
    await new Promise((r) => setTimeout(r, 2600))
    expect(screen.queryByTestId('install-prompt')).toBeNull()
    expect(sessionPromptFree()).toBe(true)
  }, 15000)
})
