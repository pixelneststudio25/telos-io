// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OnboardingFlow } from '../src/app/onboarding/OnboardingFlow'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { YouScreen } from '../src/app/you/YouScreen'
import { ToastProvider } from '../src/components/Toast'
import { addDays } from '../src/domain/dates'
import { HINT_KEY, NAME_PROMPT_KEY, markHintPending, showIntentionOn } from '../src/lib/firstRun'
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

describe('Setup hands over to the first Today hint', () => {
  it('marks the hint pending when first-run setup finishes', async () => {
    const s = await store(dataWith())
    render(<ToastProvider><OnboardingFlow store={s} mode="first" /></ToastProvider>)
    fireEvent.click(btn('Get started'))
    fireEvent.click(await screen.findByRole('button', { name: 'Start blank' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    await waitFor(() => expect(s.getSnapshot().data.settings.onboarded).toBe(true))
    expect(localStorage.getItem(HINT_KEY)).toBe('pending')
  })
  it('does not mark it for Replay setup', async () => {
    const s = await store(dataWith({ habits: [habit()], settings: { ...dataWith().settings, onboarded: true } }))
    const onClose = vi.fn()
    render(<ToastProvider><OnboardingFlow store={s} mode="replay" onClose={onClose} /></ToastProvider>)
    fireEvent.click(await screen.findByRole('button', { name: 'Start blank' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(localStorage.getItem(HINT_KEY)).toBeNull()
  })
  it('shows the Welcome mark large, then as a small mark in the header on the next step', async () => {
    const s = await store(dataWith())
    const { container } = render(<ToastProvider><OnboardingFlow store={s} mode="first" /></ToastProvider>)
    const marks = () => [...container.querySelectorAll('svg')].filter((el) => el.getAttribute('viewBox') === '38.6 0 1396.8 1716')
    expect(marks().map((m) => m.getAttribute('height'))).toEqual(['88'])
    fireEvent.click(btn('Get started'))
    await screen.findByRole('heading', { level: 1, name: 'What do you want to work on?' })
    await waitFor(() => expect(marks().map((m) => m.getAttribute('height'))).toEqual(['22']))
  })
})

describe('First Today hint', () => {
  const mount = async (d = dataWith({ habits: [habit({ id: 'w', name: 'Water' })] })) => {
    const s = await store(d)
    render(<ToastProvider><TodayScreen store={s} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
    return s
  }
  it('appears under the first habit after setup', async () => {
    markHintPending()
    await mount()
    expect(await screen.findByTestId('first-hint')).toHaveProperty('textContent', 'Tap the circle when it’s done.')
  })
  it('is not there for people who never ran setup here', async () => {
    await mount()
    expect(screen.queryByTestId('first-hint')).toBeNull()
  })
  it('goes for good when tapped', async () => {
    markHintPending()
    await mount()
    fireEvent.click(await screen.findByTestId('first-hint'))
    expect(screen.queryByTestId('first-hint')).toBeNull()
    expect(localStorage.getItem(HINT_KEY)).toBe('done')
  })
  it('goes for good at the first completion', async () => {
    markHintPending()
    await mount()
    await screen.findByTestId('first-hint')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Water done' }))
    await waitFor(() => expect(screen.queryByTestId('first-hint')).toBeNull())
    expect(localStorage.getItem(HINT_KEY)).toBe('done')
  })
  it('does not show on an empty Today', async () => {
    markHintPending()
    await mount(dataWith())
    expect(screen.queryByTestId('first-hint')).toBeNull()
    expect(screen.getByText('Start with one habit')).toBeTruthy()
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
