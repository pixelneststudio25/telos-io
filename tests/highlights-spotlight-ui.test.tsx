// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { ToastProvider } from '../src/components/Toast'
import type { Data } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, doneLogs, habit, span } from './helpers'

let n = 0
async function mount(data: Data, goTo = vi.fn()) {
  const db = new TelosDB(`spotlight-${n++}`)
  const d = { ...data, settings: { ...data.settings, onboarded: true } }
  await replaceAll(db, d)
  const store = new Store(db, d)
  render(<ToastProvider><TodayScreen store={store} goTo={goTo} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
  return goTo
}
// Monday 2026-12-07, morning. The 30 days ending yesterday are 11-07 to 12-06.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-07T09:00:00')); localStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

const steady = () => dataWith({ habits: [habit({ id: 'a', name: 'Water' })], logs: doneLogs('a', ...span('2026-11-07', '2026-12-06')) })

describe('the Habit spotlight card on Today', () => {
  it('shows for a steady habit, with its name and how many of the last days it was done', async () => {
    await mount(steady())
    const card = await screen.findByTestId('spotlight-card')
    expect(card.textContent).toContain('Habit spotlight')
    expect(card.textContent).toContain('Water')
    expect(card.textContent).toContain('30 of 30 days')
    expect(card.textContent).toContain('One of your steadiest habits.')
  })
  it('names its habit in the card, and praises a 28-of-30 habit as steady but a 20-of-30 habit only as holding up', async () => {
    const days = span('2026-11-07', '2026-12-06')
    await mount(dataWith({ habits: [habit({ id: 'a', name: 'Water' })], logs: doneLogs('a', ...days.slice(0, 28)) }))
    const card = await screen.findByTestId('spotlight-card')
    expect(card.getAttribute('data-habit')).toBe('a')
    expect(card.textContent).toContain('28 of 30 days. One of your steadiest habits.')
    cleanup()
    await mount(dataWith({ habits: [habit({ id: 'a', name: 'Water' })], logs: doneLogs('a', ...days.slice(0, 20)) }))
    expect((await screen.findByTestId('spotlight-card')).textContent).toContain('20 of 30 days. A habit that is holding up well.')
  })
  it('opens a sheet with the numbers, and Open Habits goes to the Habits tab', async () => {
    const goTo = await mount(steady())
    fireEvent.click(await screen.findByTestId('spotlight-card'))
    const sheet = await screen.findByRole('dialog', { name: 'Habit spotlight' })
    expect(within(sheet).getByTestId('spotlight-count').textContent).toContain('30 of 30 days')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Open Habits' }))
    expect(goTo).toHaveBeenCalledWith('habits')
  })
  it('shows nothing for a new account', async () => {
    await mount(dataWith({ habits: [habit({ id: 'n', name: 'New', createdAt: '2026-12-07' })] }))
    await new Promise((r) => setTimeout(r, 600))
    expect(screen.queryByTestId('spotlight-card')).toBeNull()
  })
  it('is a whole-card tap target that screen readers hear as opening details', async () => {
    await mount(steady())
    const card = await screen.findByTestId('spotlight-card')
    expect(card.closest('button')?.textContent).toContain('Opens details.')
  })
})
