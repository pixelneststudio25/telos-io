// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../src/components/Toast'
import { emptyData } from '../src/domain/types'
import { HabitsScreen } from '../src/app/habits/HabitsScreen'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { D, habit } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers() })
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T09:00:00')) })

let sequence = 0
async function mount(habits = [habit({ id: 'read', name: 'Read' })], seasons: ReturnType<typeof emptyData>['seasons'] = []) {
  const db = new TelosDB(`habits-ui-${sequence++}`)
  const data = { ...emptyData(), habits, seasons }
  await replaceAll(db, data)
  const store = new Store(db, data)
  const onCreate = vi.fn()
  const onEdit = vi.fn()
  const onCreateTemporary = vi.fn()
  render(<ToastProvider><HabitsScreen store={store} onCreate={onCreate} onEdit={onEdit} onCreateTemporary={onCreateTemporary} /></ToastProvider>)
  return { store, onCreate, onEdit, onCreateTemporary }
}

function openHabit(name: string) {
  fireEvent.click(screen.getByText(name).closest('button')!)
}

describe('Pass 5 Habits experience', () => {
  it('tells the shell when a detail screen is open, so the Add button can step aside', async () => {
    const db = new TelosDB(`habits-ui-sub-${sequence++}`)
    const data = { ...emptyData(), habits: [habit({ id: 'read', name: 'Read' })] }
    await replaceAll(db, data)
    const store = new Store(db, data)
    const onSubpage = vi.fn()
    render(<ToastProvider><HabitsScreen store={store} onCreate={() => {}} onEdit={() => {}} onCreateTemporary={() => {}} onSubpage={onSubpage} /></ToastProvider>)
    fireEvent.click(screen.getByText('Read').closest('button')!)
    await waitFor(() => expect(onSubpage).toHaveBeenLastCalledWith(true))
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }))
    await waitFor(() => expect(onSubpage).toHaveBeenLastCalledWith(false))
  })

  it('opens straight to a habit when Progress asks for it, then clears the request once', async () => {
    const db = new TelosDB(`habits-ui-open-${sequence++}`)
    const data = { ...emptyData(), habits: [habit({ id: 'read', name: 'Read' }), habit({ id: 'run', name: 'Run', order: 1 })] }
    await replaceAll(db, data)
    const store = new Store(db, data)
    const onSubpage = vi.fn()
    const onOpenedHabit = vi.fn()
    render(<ToastProvider><HabitsScreen store={store} onCreate={() => {}} onEdit={() => {}} onCreateTemporary={() => {}} onSubpage={onSubpage} openHabitId="run" onOpenedHabit={onOpenedHabit} /></ToastProvider>)
    expect(await screen.findByRole('heading', { name: 'Run' })).toBeTruthy()
    expect(screen.queryByRole('tablist', { name: 'Habits sections' })).toBeNull()
    await waitFor(() => expect(onSubpage).toHaveBeenLastCalledWith(true))
    expect(onOpenedHabit).toHaveBeenCalledTimes(1)
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('tablist', { name: 'Habits sections' })).toBeTruthy()
  })

  it('shows a long habit name in full on the list instead of cutting it off', async () => {
    await mount([habit({ id: 'long', name: 'Read ten pages of a book before bed' })])
    const title = screen.getByText('Read ten pages of a book before bed')
    expect(title.className).toContain('line-clamp-2')
    expect(title.className).not.toContain('truncate')
  })

  it('opens the habit detail, creates a habit journal entry, and preserves it in the Store', async () => {
    const { store } = await mount()
    openHabit('Read')
    expect(await screen.findByText('Last 12 weeks')).toBeTruthy()
    expect(screen.getByText('Journal')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Add journal entry' }))
    fireEvent.change(screen.getByPlaceholderText('What would you like to remember?'), { target: { value: 'A small start felt easier today.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }))

    await waitFor(() => expect(store.getSnapshot().data.habitNotes).toHaveLength(1))
    // During the sheet's exit animation the editor can briefly contain the same text.
    // Assert the saved journal paragraph, not the textarea value.
    expect(screen.getByText('A small start felt easier today.', { selector: 'p' })).toBeTruthy()
  })

  it('archives from detail and offers Undo without losing the habit', async () => {
    const { store } = await mount()
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'Archive habit' }))

    await waitFor(() => expect(store.getSnapshot().data.habits[0].archivedAt).toBe(D.fri))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].archivedAt).toBeUndefined())
  })

  it('exposes row Edit and Archive actions as keyboard-focusable buttons', async () => {
    const { store, onEdit } = await mount()
    const edit = screen.getByRole('button', { name: 'Edit' })
    fireEvent.focus(edit)
    fireEvent.click(edit)
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'read' }))

    const archive = screen.getByRole('button', { name: 'Archive' })
    fireEvent.focus(archive)
    fireEvent.click(archive)
    await waitFor(() => expect(store.getSnapshot().data.habits[0].archivedAt).toBe(D.fri))
  })

  it('offers accessible move controls and persists the new active order', async () => {
    const { store } = await mount([habit({ id: 'read', name: 'Read', order: 0 }), habit({ id: 'write', name: 'Write', order: 1 })])
    fireEvent.click(screen.getByRole('button', { name: 'Move Write up' }))
    await waitFor(() => expect(store.getSnapshot().data.habits.map((h) => h.id)).toEqual(['write', 'read']))
  })

  it('supports keyboard navigation between the Habits and Seasons tabs', async () => {
    await mount()
    const habitsTab = screen.getByRole('tab', { name: 'habits' })
    fireEvent.keyDown(habitsTab, { key: 'ArrowRight' })
    await waitFor(() => expect(screen.getByRole('tab', { name: 'seasons' }).getAttribute('aria-selected')).toBe('true'))
    await waitFor(() => expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe('habits-tab-seasons'))
    fireEvent.keyDown(screen.getByRole('tab', { name: 'seasons' }), { key: 'Home' })
    await waitFor(() => expect(screen.getByRole('tab', { name: 'habits' }).getAttribute('aria-selected')).toBe('true'))
  })

  it('shows search only above seven active habits and keeps the active order', async () => {
    const habits = Array.from({ length: 8 }, (_, index) => habit({ id: `h${index}`, name: `Habit ${index + 1}`, order: index }))
    await mount(habits)
    expect(screen.getByRole('searchbox', { name: 'Search habits' })).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search habits' }), { target: { value: 'habit 8' } })
    expect(screen.getByText('Habit 8')).toBeTruthy()
    expect(screen.queryByText('Habit 1')).toBeNull()
    expect(screen.getByText(/Clear search to reorder/)).toBeTruthy()
  })

  it('offers a choice when restoring an expired temporary habit', async () => {
    const oldSeason = { id: 'old', name: 'Old Season', startsAt: D.mon, endsAt: D.thu, habitIds: ['temp'] }
    const newSeason = { id: 'new', name: 'New Season', startsAt: D.fri, endsAt: '2026-12-10', habitIds: [] }
    const temp = habit({ id: 'temp', name: 'Temp', seasonId: 'old', archiveAtSeasonEnd: true, archivedAt: D.fri, seasonAutoArchive: { seasonId: 'old', date: D.fri } })
    const { store } = await mount([temp], [oldSeason, newSeason])
    fireEvent.click(screen.getByRole('button', { name: /Archived habits/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Choose restore' }))
    fireEvent.click(await screen.findByRole('button', { name: /New Season/ }))

    await waitFor(() => expect(store.getSnapshot().data.habits[0].seasonId).toBe('new'))
    expect(store.getSnapshot().data.seasons.find((season) => season.id === 'old')?.habitIds).toEqual([])
    expect(store.getSnapshot().data.seasons.find((season) => season.id === 'new')?.habitIds).toEqual(['temp'])
  })

  it('picks Season dates with a wheel sheet instead of a native date input', async () => {
    await mount()
    fireEvent.click(screen.getByRole('tab', { name: 'seasons' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Create Season' }))
    expect(document.querySelector('input[type="date"]')).toBeNull()
    const start = screen.getByLabelText('Starts')
    expect(start.textContent).toContain('4 Dec 2026')
    fireEvent.click(start)
    const dayWheel = await screen.findByRole('listbox', { name: 'Day' })
    fireEvent.click(Array.from(dayWheel.querySelectorAll('button')).find((b) => b.textContent === '9')!)
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.getByLabelText('Starts').textContent).toContain('9 Dec 2026'))
    expect(screen.getByLabelText('Ends (inclusive)').textContent).toContain('10 Dec 2026')
  })

  it('creates a user-defined Season and attaches an existing habit', async () => {
    const { store } = await mount()
    fireEvent.click(screen.getByRole('tab', { name: 'seasons' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Create Season' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Focused week' } })
    fireEvent.click(screen.getByRole('checkbox'))
    const saveButtons = screen.getAllByRole('button', { name: 'Create Season' })
    fireEvent.click(saveButtons[saveButtons.length - 1])

    await waitFor(() => expect(store.getSnapshot().data.seasons).toHaveLength(1))
    expect(store.getSnapshot().data.seasons[0].name).toBe('Focused week')
    expect(store.getSnapshot().data.seasons[0].habitIds).toEqual(['read'])
    expect(store.getSnapshot().data.habits[0].seasonId).toBe(store.getSnapshot().data.seasons[0].id)
    expect(await screen.findByText('Day 1 of 7')).toBeTruthy()
  })

  it('switches to Seasons and offers temporary-habit creation with the selected Season id', async () => {
    const { store, onCreateTemporary } = await mount()
    await store.saveSeasonWithHabits({ id: 's1', name: 'Sprint', startsAt: D.fri, endsAt: D.sun, habitIds: [] }, [], D.fri)
    fireEvent.click(screen.getByRole('tab', { name: 'seasons' }))
    fireEvent.click(await screen.findByRole('button', { name: /Sprint/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Create a temporary habit' }))
    expect(onCreateTemporary).toHaveBeenCalledWith('s1')
  })

  it('requires explicit confirmation before unassigning a habit from its Season', async () => {
    const { store } = await mount([habit({ id: 'read', name: 'Read', seasonId: 's1' })])
    await store.createSeason({ id: 's1', name: 'Focus', startsAt: D.mon, endsAt: D.sun, habitIds: ['read'] })
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'Remove from Season' }))
    expect(screen.getByText('Remove from this Season?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Remove$/ }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].seasonId).toBeUndefined())
    expect(store.getSnapshot().data.seasons[0].habitIds).toEqual([])
  })
})
