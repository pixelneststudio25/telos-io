// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgressScreen } from '../src/app/progress/ProgressScreen'
import { ToastProvider } from '../src/components/Toast'
import { dayPrompt } from '../src/domain/reflectPrompts'
import type { Data, Reflection } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { addDays } from '../src/domain/dates'
import { dataWith, doneLogs, habit, span } from './helpers'

const TODAY = '2026-12-17' // a Thursday: Today no longer offers the recap
const title = dayPrompt(TODAY).title
beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T09:00:00`)) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

let n = 0
async function mount(data: Data, withStore = true) {
  const db = new TelosDB(`hl-page-${n++}`)
  const d = { ...data, settings: { ...data.settings, onboarded: true } }
  await replaceAll(db, d)
  const store = new Store(db, d)
  const goTo = vi.fn()
  render(<ToastProvider><ProgressScreen goTo={goTo} data={d} today={TODAY} store={withStore ? store : undefined} /></ToastProvider>)
  return { store, goTo }
}
const week = () => dataWith({ habits: [habit({ id: 'a', name: 'Water' })], logs: doneLogs('a', ...span('2026-12-07', '2026-12-13')) })
const mine = (p: Partial<Reflection> = {}): Reflection => ({ id: 'm1', date: TODAY, promptId: dayPrompt(TODAY).id, chips: [], text: 'Done.', createdAt: 'a', updatedAt: 'a', ...p })
const open = async () => { fireEvent.click(screen.getByTestId('highlights-row')); await screen.findByTestId('highlights-list') }
const openEmpty = async () => { fireEvent.click(screen.getByTestId('highlights-row')); await screen.findByTestId('highlights-empty') }

describe('Highlights screen in Progress', () => {
  it('has an entry row on the Progress list', async () => {
    await mount(week())
    const row = screen.getByTestId('highlights-row')
    expect(row.textContent).toContain('Highlights')
    expect(row.textContent).toContain('Last week, your next badge and more')
  })
  it('has no row without a store, or without any habit', async () => {
    await mount(week(), false)
    expect(screen.queryByTestId('highlights-row')).toBeNull()
    cleanup()
    await mount(dataWith())
    expect(screen.queryByTestId('highlights-row')).toBeNull()
  })
  it('lists last week’s recap even though Today has dropped it, plus the open question in the morning', async () => {
    await mount(week()); await open()
    expect(screen.getByTestId('recap-card')).toBeTruthy()
    const q = screen.getByTestId('reflect-card')
    expect(q.textContent).toContain(title)
  })
  it('counts the cards in the heading', async () => {
    await mount(week()); await open()
    const cards = screen.getByTestId('highlights-list').children.length
    expect(screen.getByText(`${cards} ${cards === 1 ? 'card' : 'cards'}`)).toBeTruthy()
    expect(cards).toBeGreaterThanOrEqual(2)
  })
  it('opens the recap sheet from its card', async () => {
    await mount(week()); await open()
    fireEvent.click(screen.getByTestId('recap-card'))
    expect(await screen.findByTestId('recap-habits')).toBeTruthy()
  })
  it('opens the day question from its card and saves an answer under today’s date and question', async () => {
    const { store } = await mount(week()); await open()
    fireEvent.click(screen.getByTestId('reflect-card'))
    const box = await screen.findByRole('textbox')
    fireEvent.change(box, { target: { value: 'A calm week.' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^save$/i })) })
    await waitFor(() => expect(store.getSnapshot().data.reflections).toHaveLength(1))
    expect(store.getSnapshot().data.reflections[0]).toMatchObject({ date: TODAY, promptId: dayPrompt(TODAY).id, text: 'A calm week.' })
  })
  it('opens the week question from the recap sheet, dated the last day of that week', async () => {
    const { store } = await mount(week()); await open()
    fireEvent.click(screen.getByTestId('recap-card'))
    await screen.findByTestId('recap-habits')
    fireEvent.click(screen.getByRole('button', { name: /reflect on your week/i }))
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Steady.' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^save$/i })) })
    await waitFor(() => expect(store.getSnapshot().data.reflections).toHaveLength(1))
    expect(store.getSnapshot().data.reflections[0].date).toBe('2026-12-13')
  })
  it('drops the question card once today’s question has an answer', async () => {
    await mount({ ...week(), reflections: [mine()] }); await open()
    expect(screen.queryByTestId('reflect-card')).toBeNull()
    expect(screen.getByTestId('recap-card')).toBeTruthy()
  })
  it('still offers the question when only a deleted answer exists', async () => {
    await mount({ ...week(), reflections: [mine({ text: '', deletedAt: 'x' })] }); await open()
    expect(screen.getByTestId('reflect-card')).toBeTruthy()
  })
  it('says there is nothing yet when no card applies', async () => {
    await mount({ ...dataWith({ habits: [habit({ id: 'a', createdAt: TODAY })] }), reflections: [mine()] }); await openEmpty()
    expect(screen.getByTestId('highlights-empty').textContent).toContain('Nothing to highlight yet')
    expect(screen.getByText('0 cards')).toBeTruthy()
  })
  it('lists the next badge and the habit spotlight, and opens each sheet', async () => {
    // 20 days in a row ending today: a badge is partway, and the habit is steady enough to spotlight.
    await mount(dataWith({ habits: [habit({ id: 'a', name: 'Water' })], logs: doneLogs('a', ...span(addDays(TODAY, -19), TODAY)) })); await open()
    expect(screen.getByTestId('badge-card').getAttribute('data-badge')).toBe('streak-30')
    expect(screen.getByTestId('spotlight-card').getAttribute('data-habit')).toBe('a')
    fireEvent.click(screen.getByTestId('badge-card'))
    await waitFor(() => expect(screen.getAllByText(/20 of 30/).length).toBeGreaterThan(1)) // the card and its sheet
  })
  it('offers no day question when every habit is archived', async () => {
    await mount({ ...week(), habits: [habit({ id: 'a', name: 'Water', archivedAt: '2026-12-01' })] }); await openEmpty()
    expect(screen.queryByTestId('reflect-card')).toBeNull()
  })
  it('goes back to the Progress list', async () => {
    await mount(week()); await open()
    fireEvent.click(screen.getByRole('button', { name: /back/i }))
    expect(await screen.findByTestId('highlights-row')).toBeTruthy()
    expect(screen.queryByTestId('highlights-list')).toBeNull()
  })
})
