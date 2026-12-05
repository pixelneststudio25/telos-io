// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgressScreen } from '../src/app/progress/ProgressScreen'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { ToastProvider } from '../src/components/Toast'
import { readLastShown, writeLastShown } from '../src/lib/insightMemory'
import { emptyData, type Data } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { D, dataWith, doneLogs, habit, span } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers() })
const TODAY = D.fri

const reader = habit({ id: 'a', name: 'Read', createdAt: '2026-11-14' })
const runner = habit({ id: 'b', name: 'Run', createdAt: '2026-11-14', order: 1 })
/** Read has picked up: 5 of 6 days this week, 2 of 7 last week. */
const improving = (p: Partial<Data> = {}) => dataWith({ habits: [reader], logs: doneLogs('a', '2026-11-21', '2026-11-22', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-03'), ...p })
const show = (d: Data) => render(<ProgressScreen goTo={vi.fn()} data={d} today={TODAY} />)

describe('Insight on Progress', () => {
  it('shows one calm sentence and remembers it for the day', async () => {
    show(improving())
    const card = screen.getByTestId('insight-card')
    expect(card.dataset.insight).toBe('improving')
    expect(within(card).getByText(/Read has been steadier this week: 5 of 6 days, up from 2 of 7\./)).toBeTruthy()
    await waitFor(() => expect(readLastShown()).toMatchObject({ date: TODAY, insight: { id: 'improving', habitId: 'a' } }))
    expect(screen.getAllByTestId('insight-card')).toHaveLength(1)
  })

  it('keeps showing the same insight all day, even after the data changes', () => {
    writeLastShown({ date: TODAY, insight: { id: 'best-weekday', tone: 'positive', weekday: 2 } })
    show(improving())
    expect(screen.getByTestId('insight-card').dataset.insight).toBe('best-weekday')
    expect(screen.getByText('Tuesdays are your strongest days lately.')).toBeTruthy()
  })

  it('does not show a negative insight right after a negative one', () => {
    writeLastShown({ date: '2026-12-03', insight: { id: 'slipping', tone: 'negative', habitId: 'zzz' } })
    const slipping = dataWith({ habits: [reader], logs: doneLogs('a', ...span('2026-11-21', '2026-11-26'), '2026-11-29', '2026-12-01') })
    show(slipping)
    expect(screen.queryByTestId('insight-card')).toBeNull()
  })

  it('shows nothing when the data is too thin', () => {
    show(dataWith({ habits: [habit({ createdAt: D.thu })], logs: doneLogs('h1', D.thu) }))
    expect(screen.queryByTestId('insight-card')).toBeNull()
  })

  it('ignores a damaged saved value', () => {
    localStorage.setItem('telos.insight.last', '{"date":"nope"')
    expect(readLastShown()).toBeNull()
    localStorage.setItem('telos.insight.last', JSON.stringify({ date: TODAY, insight: { id: 'made-up', tone: 'positive' } }))
    expect(readLastShown()).toBeNull()
  })
})

describe('Weekly recap', () => {
  const perfectWeek = () => dataWith({ habits: [reader], logs: doneLogs('a', ...span('2026-11-23', '2026-11-29')) })
  const mixed = () => dataWith({ habits: [reader, runner], logs: [...doneLogs('a', ...span('2026-11-23', '2026-11-29')), ...doneLogs('b', '2026-11-23', '2026-11-25', '2026-11-27')] })
  const withReward = (d: Data, reward: Data['settings']['reward']) => ({ ...d, settings: { ...d.settings, reward } })

  it('summarizes the last finished week with counts, perfect days and the strongest habit', () => {
    show(mixed())
    const recap = screen.getByTestId('progress-recap')
    expect(within(recap).getByText(/Last week · Nov 23 . 29/)).toBeTruthy()
    expect(within(recap).getByText('10 of 14 habits done')).toBeTruthy()
    expect(within(recap).getByText(/3 perfect days · Strongest habit: Read/)).toBeTruthy()
    expect(within(recap).getByText('A steady week.')).toBeTruthy()
  })

  it('is words only in Quiet', () => {
    show(withReward(mixed(), 'quiet'))
    expect(within(screen.getByTestId('progress-recap')).queryByRole('progressbar')).toBeNull()
  })

  it('adds the goal line in Balanced, with no gold sweep even for a perfect week', () => {
    show(withReward(perfectWeek(), 'balanced'))
    const bar = within(screen.getByTestId('progress-recap')).getByRole('progressbar', { name: 'Last week' })
    expect(bar.getAttribute('aria-valuenow')).toBe('100')
    expect(bar.querySelectorAll('[aria-hidden="true"]')).toHaveLength(0)
  })

  it('sweeps gold in Full only when the week was perfect', () => {
    show(withReward(perfectWeek(), 'full'))
    expect(within(screen.getByTestId('progress-recap')).getByRole('progressbar').querySelectorAll('[aria-hidden="true"]')).toHaveLength(1)
    expect(screen.getByText('Every habit, every day it was scheduled.')).toBeTruthy()
    cleanup()
    show(withReward(mixed(), 'full'))
    expect(within(screen.getByTestId('progress-recap')).getByRole('progressbar').querySelectorAll('[aria-hidden="true"]')).toHaveLength(0)
  })

  it('stays hidden when last week had nothing to score', () => {
    show(dataWith({ habits: [habit({ createdAt: '2026-12-01' })], logs: doneLogs('h1', '2026-12-01') }))
    expect(screen.queryByTestId('progress-recap')).toBeNull()
  })
})

describe('Insight in the Today carousel', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T09:00:00')) })
  let n = 0
  async function mount(d: Data) {
    const db = new TelosDB(`insights-today-${n++}`)
    await replaceAll(db, d)
    const store = new Store(db, d)
    render(<ToastProvider><TodayScreen store={store} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
  }

  it('adds an Insight card for today and hides it on other days', async () => {
    await mount({ ...emptyData(), ...improving() })
    const card = await screen.findByTestId('insight-card')
    expect(card.dataset.insight).toBe('improving')
    fireEvent.click(screen.getByRole('button', { name: /^Previous day/ }))
    await waitFor(() => expect(screen.queryByTestId('insight-card')).toBeNull())
  })

  it('leaves the carousel as it was when there is no insight', async () => {
    await mount({ ...emptyData(), habits: [habit({ createdAt: D.thu })] })
    await screen.findByLabelText('Today at a glance')
    expect(screen.queryByTestId('insight-card')).toBeNull()
  })
})
