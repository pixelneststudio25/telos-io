// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OnboardingFlow } from '../src/app/onboarding/OnboardingFlow'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { YouScreen } from '../src/app/you/YouScreen'
import { ToastProvider } from '../src/components/Toast'
import { addDays } from '../src/domain/dates'
import { NAME_PROMPT_KEY, showIntentionOn } from '../src/lib/firstRun'
import { TOUR_KEY, readTour } from '../src/lib/tour'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import type { Data } from '../src/domain/types'
import { dataWith, habit } from './helpers'

const at = (iso: string) => vi.setSystemTime(new Date(`${iso}T09:00:00`))
beforeEach(() => { sessionStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); at('2026-12-06') })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

let n = 0
async function store(data: Data) {
  const db = new TelosDB(`p82-${n++}`)
  await replaceAll(db, data)
  return new Store(db, data)
}
const btn = (name: string | RegExp) => screen.getByRole('button', { name })

describe('Setup hands over to the app tour', () => {
  it('starts the tour when first-run setup finishes', async () => {
    const s = await store(dataWith())
    render(<ToastProvider><OnboardingFlow store={s} mode="first" /></ToastProvider>)
    fireEvent.click(btn('Get started'))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    fireEvent.click(await screen.findByRole('button', { name: 'No' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Start blank' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    fireEvent.click(await screen.findByRole('button', { name: 'No reminders' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Start Telos' }))
    await waitFor(() => expect(s.getSnapshot().data.settings.onboarded).toBe(true))
    expect(readTour()).toEqual({ active: true, at: 0, tips: [] })
  })
  it('does not start it for Replay setup', async () => {
    const s = await store(dataWith({ habits: [habit()], settings: { ...dataWith().settings, onboarded: true } }))
    const onClose = vi.fn()
    render(<ToastProvider><OnboardingFlow store={s} mode="replay" onClose={onClose} /></ToastProvider>)
    fireEvent.click(await screen.findByRole('button', { name: 'Start blank' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Start Telos' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(localStorage.getItem(TOUR_KEY)).toBeNull()
  })
  it('shows the Welcome mark large, then as a small mark in the header on the next step', async () => {
    const s = await store(dataWith())
    const { container } = render(<ToastProvider><OnboardingFlow store={s} mode="first" /></ToastProvider>)
    const marks = () => [...container.querySelectorAll('svg')].filter((el) => el.getAttribute('viewBox') === '38.6 0 1396.8 1716')
    expect(marks().map((m) => m.getAttribute('height'))).toEqual(['56'])
    fireEvent.click(btn('Get started'))
    await screen.findByRole('heading', { level: 1, name: 'What should we call you?' })
    await waitFor(() => expect(marks().map((m) => m.getAttribute('height'))).toEqual([]))
  })
})

describe('Tour anchor on Today', () => {
  const mount = async (d: Data) => {
    const s = await store(d)
    const view = render(<ToastProvider><TodayScreen store={s} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
    return { s, ...view }
  }
  it('marks the first open habit the tour points at', async () => {
    const { container } = await mount(dataWith({ habits: [habit({ id: 'w', name: 'Water' }), habit({ id: 'r', name: 'Read', order: 1 })] }))
    await screen.findByText('Water')
    const marked = container.querySelectorAll('[data-tour="complete"]')
    expect(marked).toHaveLength(1)
    expect(marked[0].getAttribute('data-habit')).toBe('w')
  })
  it('prefers a plain done-or-not habit over a counter that comes first', async () => {
    const { container } = await mount(dataWith({ habits: [habit({ id: 'c', name: 'Glasses', type: 'count', goal: 8 }), habit({ id: 'd', name: 'Stretch', order: 1 })] }))
    await screen.findByText('Stretch')
    expect(container.querySelector('[data-tour="complete"]')?.getAttribute('data-habit')).toBe('d')
  })
  it('has no mark on an empty Today', async () => {
    const { container } = await mount(dataWith())
    expect(screen.getByText('Start with one habit')).toBeTruthy()
    expect(container.querySelector('[data-tour="complete"]')).toBeNull()
  })
  it('no longer shows the old first-run hint', async () => {
    await mount(dataWith({ habits: [habit({ id: 'w', name: 'Water' })] }))
    await screen.findByText('Water')
    expect(screen.queryByTestId('first-hint')).toBeNull()
  })
})

describe('Intention on Today', () => {
  const days = Array.from({ length: 6 }, (_, i) => addDays('2026-12-01', i))
  const on = days.find((d) => showIntentionOn(d))!
  const off = days.find((d) => !showIntentionOn(d))!
  const mount = async (intention?: string) => {
    const s = await store(dataWith({ habits: [habit()], settings: { ...dataWith().settings, onboarded: true, ...(intention ? { intention } : {}) } }))
    render(<ToastProvider><TodayScreen store={s} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
  }
  it('shows quietly on its days', async () => { at(on); await mount('Be steadier'); expect(screen.getByTestId('intention').textContent).toBe('Be steadier') })
  it('stays away on the other days', async () => { at(off); await mount('Be steadier'); expect(screen.queryByTestId('intention')).toBeNull() })
  it('shows nothing when there is no intention', async () => { at(on); await mount(); expect(screen.queryByTestId('intention')).toBeNull() })
})

describe('Name prompt on You', () => {
  const mountYou = async (name: string) => {
    const s = await store(dataWith({ habits: [habit()], settings: { ...dataWith().settings, onboarded: true, name } }))
    render(<ToastProvider><YouScreen store={s} /></ToastProvider>)
  }
  it('shows once for a skipped name, opens the Name page, and never returns', async () => {
    await mountYou('')
    const card = screen.getByTestId('name-prompt')
    expect(localStorage.getItem(NAME_PROMPT_KEY)).toBe('1')
    fireEvent.click(within(card).getByRole('button', { name: 'Add name' }))
    expect(await screen.findByLabelText('Your name')).toBeTruthy()
    cleanup()
    await mountYou('')
    expect(screen.queryByTestId('name-prompt')).toBeNull()
  })
  it('is not shown when there is a name', async () => {
    await mountYou('Ada')
    expect(screen.queryByTestId('name-prompt')).toBeNull()
    expect(localStorage.getItem(NAME_PROMPT_KEY)).toBeNull()
  })
})
