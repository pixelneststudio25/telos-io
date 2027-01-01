// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OnboardingFlow } from '../src/app/onboarding/OnboardingFlow'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { ToastProvider } from '../src/components/Toast'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith } from './helpers'

beforeEach(() => { sessionStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-06T09:00:00')) })
afterEach(() => { cleanup(); vi.useRealTimers() })

/** The jsdom twin of the Playwright "60-second test": counts every tap from a fresh install to the first completed habit. */
describe('Install to first completed habit', () => {
  it('takes at most eleven taps', async () => {
    const db = new TelosDB('budget-1')
    await replaceAll(db, dataWith())
    const store = new Store(db, dataWith())
    let taps = 0
    const tap = (el: HTMLElement) => { taps++; fireEvent.click(el) }
    const { unmount } = render(<ToastProvider><OnboardingFlow store={store} mode="first" /></ToastProvider>)
    tap(screen.getByRole('button', { name: 'Get started' }))
    tap(await screen.findByRole('button', { name: 'Skip for now' }))
    tap(await screen.findByRole('button', { name: 'No' }))
    tap(await screen.findByRole('checkbox', { name: /^Body/ }))
    tap(screen.getByRole('button', { name: 'Continue' }))
    tap(await screen.findByRole('checkbox', { name: 'Drink a glass of water' }))
    tap(screen.getByRole('button', { name: 'Continue' }))
    tap(await screen.findByRole('button', { name: 'Continue' }))
    tap(await screen.findByRole('button', { name: 'No reminders' }))
    tap(await screen.findByRole('button', { name: 'Start Telos' }))
    await waitFor(() => expect(store.getSnapshot().data.habits).toHaveLength(1))
    unmount()
    render(<ToastProvider><TodayScreen store={store} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
    tap(await screen.findByRole('checkbox', { name: 'Mark Drink a glass of water done' }))
    await waitFor(() => expect(store.getSnapshot().data.logs.some((l) => l.done)).toBe(true))
    expect(taps).toBeLessThanOrEqual(11)
  })
})
