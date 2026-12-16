// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TodayScreen } from '../src/app/today/TodayScreen'
import todayScreenSource from '../src/app/today/TodayScreen.tsx?raw'
import { ToastProvider } from '../src/components/Toast'
import { dayPrompt } from '../src/domain/reflectPrompts'
import type { Data, Reflection } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, habit } from './helpers'

const DAY = '2026-12-07'
const title = dayPrompt(DAY).title
const at = (hour: number) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${DAY}T${String(hour).padStart(2, '0')}:00:00`)) }
beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

let n = 0
async function mount(data: Data) {
  const db = new TelosDB(`reflect-card-${n++}`)
  const d = { ...data, settings: { ...data.settings, onboarded: true } }
  await replaceAll(db, d)
  const store = new Store(db, d)
  render(<ToastProvider><TodayScreen store={store} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
  return store
}
const base = () => dataWith({ habits: [habit({ id: 'a', name: 'Water' })] })
const card = () => screen.queryByTestId('reflect-card')
const mine = (p: Partial<Reflection> = {}): Reflection => ({ id: 'm1', date: DAY, promptId: dayPrompt(DAY).id, chips: [], text: 'Already wrote.', createdAt: 'a', updatedAt: 'a', ...p })

describe('the evening reflection card on Today', () => {
  it('shows in the evening with today’s question and a line to write', async () => {
    at(19); await mount(base())
    const c = await screen.findByTestId('reflect-card')
    expect(c.textContent).toContain('Evening reflection')
    expect(c.textContent).toContain(title)
    expect(c.textContent).toContain('Write a line.')
    expect(c.closest('button')?.textContent).toContain('Opens the reflection.')
  })
  it('leads the strip in the evening, ahead of the other cards', async () => {
    at(19); await mount({ ...base(), seasons: [{ id: 's1', name: 'Winter', startsAt: '2026-12-01', endsAt: '2026-12-31', habitIds: [] }] })
    await screen.findByTestId('reflect-card')
    const order = [...document.querySelectorAll('[data-testid="reflect-card"], [data-testid="season-card"]')].map((e) => e.getAttribute('data-testid'))
    expect(order[0]).toBe('reflect-card')
  })
  it.each([[9], [13], [16]])('is not shown at %i:00', async (hour) => {
    at(hour); await mount(base())
    await new Promise((r) => setTimeout(r, 600))
    expect(card()).toBeNull()
  })
  it('is not shown on a past day', async () => {
    at(19); await mount(base())
    await screen.findByTestId('reflect-card')
    fireEvent.click(screen.getByRole('button', { name: /^Previous day/ }))
    await waitFor(() => expect(card()).toBeNull())
  })
  it('is not shown for an account with no habits', async () => {
    at(19); await mount(dataWith({ habits: [] }))
    await new Promise((r) => setTimeout(r, 600))
    expect(card()).toBeNull()
  })
  it('is not shown once today’s question has an answer, but a deleted answer does not count', async () => {
    at(19); await mount({ ...base(), reflections: [mine()] })
    await new Promise((r) => setTimeout(r, 600))
    expect(card()).toBeNull()
    cleanup()
    await mount({ ...base(), reflections: [mine({ text: '', deletedAt: 'z' })] })
    expect(await screen.findByTestId('reflect-card')).toBeTruthy()
  })
  it('an answer to a different day’s question does not hide it', async () => {
    at(19); await mount({ ...base(), reflections: [mine({ date: '2026-12-06' }), mine({ id: 'm2', promptId: 'week-worked' })] })
    expect(await screen.findByTestId('reflect-card')).toBeTruthy()
  })
  it('opens today’s question, and saving it removes the card', async () => {
    at(19); const store = await mount(base())
    fireEvent.click(await screen.findByTestId('reflect-card'))
    expect(await screen.findByRole('dialog', { name: title })).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'A quiet evening.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(store.getSnapshot().data.reflections).toHaveLength(1))
    expect(store.getSnapshot().data.reflections[0]).toMatchObject({ date: DAY, promptId: dayPrompt(DAY).id, text: 'A quiet evening.' })
    await waitFor(() => expect(card()).toBeNull())
  })
  it('goes away when the question is answered somewhere else', async () => {
    at(19); const store = await mount(base())
    await screen.findByTestId('reflect-card')
    await act(async () => { await store.addReflection(mine()) })
    await waitFor(() => expect(card()).toBeNull())
  })
  it('shows in Quiet reward style too, because writing is not a reward', async () => {
    at(19); const d = base()
    await mount({ ...d, settings: { ...d.settings, reward: 'quiet' } })
    expect(await screen.findByTestId('reflect-card')).toBeTruthy()
  })
  it('keeps the prompt words out of first load: Today only imports them on demand', () => {
    const src = todayScreenSource
    expect(src).not.toMatch(/from '[^']*reflectPrompts'/)
    expect(src).toMatch(/import\('\.\.\/\.\.\/domain\/reflectPrompts'\)/)
  })
})
