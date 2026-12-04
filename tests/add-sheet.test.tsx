// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AddHabitSheet } from '../src/app/add/AddHabitSheet'
import { ToastProvider } from '../src/components/Toast'
import { emptyData, type Habit, type Season } from '../src/domain/types'
import { addDays, toKey } from '../src/domain/dates'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { HABIT_ICON_NAMES } from '../src/icons'
import { habit } from './helpers'

afterEach(() => cleanup())

let serial = 0
async function setup(existing: Habit[] = [], seasons: Season[] = [], initialSeasonId = '') {
  const db = new TelosDB(`add-sheet-${serial++}`)
  const data = { ...emptyData(), habits: existing, seasons }
  await replaceAll(db, data)
  const store = new Store(db, data)
  const onClose = vi.fn()
  const onViewHabits = vi.fn()
  render(<ToastProvider><AddHabitSheet open onClose={onClose} store={store} habit={null} onViewHabits={onViewHabits} initialSeasonId={initialSeasonId} /></ToastProvider>)
  return { db, store, onClose, onViewHabits }
}

it('offers the approved family of eighty habit icons', () => {
  expect(HABIT_ICON_NAMES).toHaveLength(80)
  expect(new Set(HABIT_ICON_NAMES).size).toBe(80)
})

it('saves a habit from step one with sensible defaults', async () => {
  const { store, onClose } = await setup()
  fireEvent.change(screen.getByRole('textbox', { name: 'Habit name' }), { target: { value: 'Read every day' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save habit' }))
  await waitFor(() => expect(store.getSnapshot().data.habits).toHaveLength(1))
  expect(store.getSnapshot().data.habits[0]).toMatchObject({ name: 'Read every day', type: 'done', days: [0, 1, 2, 3, 4, 5, 6], timeOfDay: 'anytime' })
  expect(onClose).toHaveBeenCalledOnce()
})

it('builds a stopwatch habit with a weekly target and reminder', async () => {
  const { store } = await setup()
  fireEvent.change(screen.getByRole('textbox', { name: 'Habit name' }), { target: { value: 'Deep work' } })
  fireEvent.click(screen.getByRole('button', { name: /Customize/ }))
  fireEvent.click(screen.getByRole('button', { name: /Timer/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Stopwatch' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: /Weekly target/ }))
  fireEvent.click(screen.getByRole('button', { name: /^4$/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('switch', { name: 'Enable reminder' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: 'chart icon' }))
  fireEvent.click(screen.getByRole('button', { name: 'Add habit' }))
  await waitFor(() => expect(store.getSnapshot().data.habits).toHaveLength(1))
  expect(store.getSnapshot().data.habits[0]).toMatchObject({ type: 'timer', timerMode: 'stopwatch', weeklyTarget: 4, reminder: '08:00', icon: 'chart' })
})

it('preselects a future Season and starts temporary-habit tracking on the Season start date', async () => {
  const today = toKey(new Date())
  const startsAt = addDays(today, 3)
  const season: Season = { id: 'upcoming', name: 'Coming focus', startsAt, endsAt: addDays(startsAt, 6), habitIds: [] }
  const { store } = await setup([], [season], 'upcoming')
  fireEvent.change(screen.getByRole('textbox', { name: 'Habit name' }), { target: { value: 'Prepare for the focus period' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save habit' }))
  await waitFor(() => expect(store.getSnapshot().data.habits).toHaveLength(1))
  expect(store.getSnapshot().data.habits[0]).toMatchObject({ createdAt: startsAt, seasonId: 'upcoming', archiveAtSeasonEnd: true })
  expect(store.getSnapshot().data.seasons[0].habitIds).toEqual([store.getSnapshot().data.habits[0].id])
})

it('opens edit as a section summary and saves the selected section', async () => {
  const old = habit({ id: 'edit-me', name: 'Read' })
  const db = new TelosDB(`add-sheet-edit-${serial++}`)
  const data = { ...emptyData(), habits: [old] }
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<ToastProvider><AddHabitSheet open onClose={() => {}} store={store} habit={old} onViewHabits={() => {}} /></ToastProvider>)
  fireEvent.click(screen.getByRole('button', { name: /What is it\?/ }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Habit name' }), { target: { value: 'Read for 15 minutes' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(store.getSnapshot().data.habits[0].name).toBe('Read for 15 minutes'))
  expect(store.getSnapshot().data.habits[0].id).toBe('edit-me')
})

it('keeps existing Season membership separate from habit editing', async () => {
  const today = toKey(new Date())
  const season: Season = { id: 'linked-season', name: 'Focused month', startsAt: today, endsAt: addDays(today, 6), habitIds: ['linked-habit'] }
  const linkedHabit = habit({ id: 'linked-habit', name: 'Read', seasonId: 'linked-season', archiveAtSeasonEnd: true })
  const db = new TelosDB(`add-sheet-linked-season-${serial++}`)
  const data = { ...emptyData(), habits: [linkedHabit], seasons: [season] }
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<ToastProvider><AddHabitSheet open onClose={() => {}} store={store} habit={linkedHabit} onViewHabits={() => {}} /></ToastProvider>)
  fireEvent.click(screen.getByRole('button', { name: /Make it yours/ }))
  fireEvent.click(screen.getByRole('button', { name: /More options/ }))
  expect(screen.getByText(/Season membership is managed separately/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /No season/ })).toBeNull()
})

it('uses a custom season picker instead of the native browser select', async () => {
  await setup()
  fireEvent.change(screen.getByRole('textbox', { name: 'Habit name' }), { target: { value: 'Read every day' } })
  fireEvent.click(screen.getByRole('button', { name: /Customize/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
  fireEvent.click(await screen.findByRole('button', { name: /More options/ }))

  expect(screen.queryByRole('combobox')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'No season' }))
  expect(screen.getByRole('listbox', { name: 'Season' })).not.toBeNull()
  expect(screen.getByRole('option', { name: 'No season' }).getAttribute('aria-selected')).toBe('true')
})

it('keeps both custom switches anchored within their tracks', async () => {
  await setup()
  fireEvent.change(screen.getByRole('textbox', { name: 'Habit name' }), { target: { value: 'Read every day' } })
  fireEvent.click(screen.getByRole('button', { name: /Customize/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))

  const reminder = await screen.findByRole('switch', { name: 'Enable reminder' })
  expect(reminder.getAttribute('aria-checked')).toBe('false')
  fireEvent.click(reminder)
  expect(reminder.getAttribute('aria-checked')).toBe('true')
  expect(reminder.querySelector('span span')?.classList.contains('left-1')).toBe(true)
  expect(reminder.querySelector('span span')?.classList.contains('top-1')).toBe(true)
  expect(reminder.querySelector('span span')?.classList.contains('translate-x-5')).toBe(true)

  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
  fireEvent.click(await screen.findByRole('button', { name: /More options/ }))
  const streak = await screen.findByRole('switch', { name: 'Track streak' })
  expect(streak.getAttribute('aria-checked')).toBe('true')
  expect(streak.querySelector('span span')?.classList.contains('left-1')).toBe(true)
  expect(streak.querySelector('span span')?.classList.contains('top-1')).toBe(true)
  expect(streak.querySelector('span span')?.classList.contains('translate-x-5')).toBe(true)
  fireEvent.click(streak)
  expect(streak.getAttribute('aria-checked')).toBe('false')
  expect(streak.querySelector('span span')?.classList.contains('left-1')).toBe(true)
  expect(streak.querySelector('span span')?.classList.contains('top-1')).toBe(true)
  expect(streak.querySelector('span span')?.classList.contains('translate-x-0')).toBe(true)
})
