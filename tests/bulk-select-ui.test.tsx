// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../src/components/Toast'
import { emptyData, type Data, type Habit } from '../src/domain/types'
import { HabitsScreen } from '../src/app/habits/HabitsScreen'
import { LONG_PRESS_MS } from '../src/lib/longPress'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { challenge, D, habit, season } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers() })
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T09:00:00')) })

let sequence = 0
const four = () => [habit({ id: 'read', name: 'Read', order: 0 }), habit({ id: 'run', name: 'Run', order: 1 }), habit({ id: 'write', name: 'Write', order: 2 }), habit({ id: 'sing', name: 'Sing', order: 3 })]
async function mount(habits: Habit[] = four(), extra: Partial<Data> = {}) {
  const db = new TelosDB(`bulk-ui-${sequence++}`)
  const base = emptyData()
  const data = { ...base, habits, ...extra, settings: { ...base.settings, ...(extra.settings ?? {}) } }
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<ToastProvider><HabitsScreen store={store} onCreate={vi.fn()} onEdit={vi.fn()} onCreateTemporary={vi.fn()} /></ToastProvider>)
  return store
}
const row = (name: string) => screen.getByText(name).closest('button')!
const habitsOf = (s: Store) => s.getSnapshot().data.habits
const select = () => { fireEvent.click(screen.getByRole('button', { name: 'List options' })); fireEvent.click(screen.getByRole('menuitem', { name: 'Select' })) }
const press = (el: Element, x = 10, y = 10) => fireEvent(el, new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: x, clientY: y }))
const move = (el: Element, x: number, y: number) => fireEvent(el, new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }))
const release = (el: Element) => fireEvent(el, new MouseEvent('pointerup', { bubbles: true }))
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
const checked = (name: string) => row(name).getAttribute('aria-checked')
/** The visible count in the header (the same words are also announced to screen readers). */
const count = () => document.querySelector('header p')?.textContent
const hasBack = () => screen.queryByRole('button', { name: 'Back to habits' })

describe('Select mode', () => {
  it('starts from the Select button, toggles rows by tapping, and counts them', async () => {
    await mount()
    expect(screen.getByRole('group', { name: 'Filter habits' })).toBeTruthy()
    select()
    expect(count()).toBe('0 selected')
    expect(screen.queryByRole('group', { name: 'Filter habits' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Search habits' })).toBeNull()
    fireEvent.click(row('Read'))
    fireEvent.click(row('Run'))
    expect(count()).toBe('2 selected')
    expect(checked('Read')).toBe('true')
    fireEvent.click(row('Read'))
    expect(count()).toBe('1 selected')
    expect(checked('Read')).toBe('false')
  })

  it('a long press starts select mode with that habit selected, and does not open it', async () => {
    await mount()
    const r = row('Write')
    press(r)
    await wait(LONG_PRESS_MS + 60)
    release(r)
    fireEvent.click(r)
    expect(count()).toBe('1 selected')
    expect(checked('Write')).toBe('true')
    await wait(700) // long enough for a detail to have appeared, as the quick-tap test shows
    expect(hasBack()).toBeNull()
  })

  it('a finger that moves is scrolling, not pressing', async () => {
    await mount()
    const r = row('Run')
    press(r, 10, 10)
    move(r, 10, 60)
    await wait(LONG_PRESS_MS + 60)
    release(r)
    expect(screen.queryByText(/selected/)).toBeNull()
    expect(screen.getByRole('button', { name: 'List options' })).toBeTruthy()
  })

  it('a quick tap still opens the habit', async () => {
    await mount()
    const r = row('Sing')
    press(r); release(r)
    fireEvent.click(r)
    expect(await screen.findByRole('button', { name: 'Back to habits' })).toBeTruthy()
  })

  it('Select all and Clear work on what is on screen, and Done leaves select mode', async () => {
    await mount()
    select()
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }))
    expect(count()).toBe('4 selected')
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(count()).toBe('0 selected')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(count()).not.toMatch(/selected/)
    expect(screen.getByRole('group', { name: 'Filter habits' })).toBeTruthy()
  })

  it('only selects habits that match the current filter', async () => {
    await mount([habit({ id: 'read', name: 'Read', order: 0, pauses: [{ from: D.mon }] }), ...four().slice(1)])
    fireEvent.click(screen.getByRole('button', { name: 'Paused' }))
    select()
    expect(screen.getByText(/Showing Paused/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }))
    expect(count()).toBe('1 selected')
    expect(screen.queryByText('Run')).toBeNull()
  })

  it('leaves select mode when the Seasons list is opened', async () => {
    await mount()
    select()
    fireEvent.click(screen.getByRole('tab', { name: 'seasons' }))
    await waitFor(() => expect(screen.queryByText(/selected/)).toBeNull())
    expect(screen.queryByRole('toolbar')).toBeNull()
  })

  it('shows no action bar until select mode, and disables the actions with nothing selected', async () => {
    await mount()
    expect(screen.queryByRole('toolbar')).toBeNull()
    select()
    const bar = screen.getByRole('toolbar', { name: 'Actions for selected habits' })
    expect(bar).toBeTruthy()
    for (const b of bar.querySelectorAll('button')) expect((b as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('Bulk actions', () => {
  it('pauses the selected habits, says so, and Undo brings them back', async () => {
    const store = await mount()
    select()
    fireEvent.click(row('Read')); fireEvent.click(row('Run'))
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(await screen.findByText('Paused 2')).toBeTruthy()
    expect(habitsOf(store).filter((h) => h.pauses?.length).map((h) => h.id).sort()).toEqual(['read', 'run'])
    expect(screen.queryByRole('toolbar')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(habitsOf(store).some((h) => h.pauses?.length)).toBe(false))
  })

  it('offers Resume only when something selected is paused, and counts what it left alone', async () => {
    const store = await mount([habit({ id: 'read', name: 'Read', order: 0, pauses: [{ from: D.mon }] }), habit({ id: 'run', name: 'Run', order: 1 })])
    select()
    fireEvent.click(row('Run'))
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull()
    fireEvent.click(row('Read'))
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(await screen.findByText('Resumed 1. 1 wasn’t paused.')).toBeTruthy()
    expect(habitsOf(store).find((h) => h.id === 'read')?.pauses).toEqual([{ from: D.mon, to: D.thu }])
  })

  it('archives the selected habits at once, with an Undo that restores them in place', async () => {
    const store = await mount()
    select()
    fireEvent.click(row('Read')); fireEvent.click(row('Write'))
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    expect(await screen.findByText('Archived 2')).toBeTruthy()
    expect(habitsOf(store).filter((h) => h.archivedAt).map((h) => h.id).sort()).toEqual(['read', 'write'])
    expect(screen.getByText('Archived habits · 2')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(habitsOf(store).some((h) => h.archivedAt)).toBe(false))
    expect(habitsOf(store).sort((a, b) => a.order - b.order).map((h) => h.id)).toEqual(['read', 'run', 'write', 'sing'])
  })

  it('warns about a running challenge before archiving, and Cancel changes nothing', async () => {
    const store = await mount(four(), { challenges: [challenge({ id: 'c1', name: 'Thirty days', length: 30, habitIds: ['read', 'run'], startsAt: D.mon })] })
    select()
    fireEvent.click(row('Read'))
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    expect(await screen.findByText('Archive 1 habit?')).toBeTruthy()
    expect(screen.getByText(/Thirty days/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByText('Archive 1 habit?')).toBeNull())
    expect(habitsOf(store).some((h) => h.archivedAt)).toBe(false)
    expect(count()).toBe('1 selected')
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await screen.findByText('Archive 1 habit?')
    const confirm = screen.getAllByRole('button', { name: 'Archive' }).find((b) => b.className.includes('btn-danger'))!
    fireEvent.click(confirm)
    expect(await screen.findByText('Archived 1')).toBeTruthy()
    expect(habitsOf(store).find((h) => h.id === 'read')?.archivedAt).toBeTruthy()
  })

  it('moves habits into a Season, and says how many were already in another one', async () => {
    const spring = season({ id: 's1', name: 'Spring', startsAt: '2026-12-01', endsAt: '2026-12-31', habitIds: [] })
    const summer = season({ id: 's2', name: 'Summer', startsAt: '2026-12-01', endsAt: '2026-12-31', habitIds: ['run'] })
    const hs = [habit({ id: 'read', name: 'Read', order: 0 }), habit({ id: 'run', name: 'Run', order: 1, seasonId: 's2' }), ...four().slice(2)]
    const store = await mount(hs, { seasons: [spring, summer] })
    select()
    fireEvent.click(row('Read')); fireEvent.click(row('Run'))
    fireEvent.click(screen.getByRole('button', { name: 'Move to Season' }))
    fireEvent.click(await screen.findByRole('button', { name: /Spring/ }))
    expect(await screen.findByText('Moved 1 to Spring. 1 is in another Season.')).toBeTruthy()
    expect(habitsOf(store).find((h) => h.id === 'read')?.seasonId).toBe('s1')
    expect(habitsOf(store).find((h) => h.id === 'run')?.seasonId).toBe('s2')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(habitsOf(store).find((h) => h.id === 'read')?.seasonId).toBeUndefined())
  })

  it('explains when there is no Season to move into', async () => {
    await mount()
    select(); fireEvent.click(row('Read'))
    fireEvent.click(screen.getByRole('button', { name: 'Move to Season' }))
    expect(await screen.findByText(/no current or upcoming Seasons/)).toBeTruthy()
  })
})

describe('Deleting archived habits', () => {
  const withArchived = () => [
    habit({ id: 'read', name: 'Read', order: 0 }),
    habit({ id: 'old1', name: 'Journal', order: 1, archivedAt: D.mon }),
    habit({ id: 'old2', name: 'Swim', order: 2, archivedAt: D.tue }),
    habit({ id: 'old3', name: 'Chess', order: 3, archivedAt: D.tue }),
  ]
  const openArchived = () => fireEvent.click(screen.getByRole('button', { name: /Archived habits/ }))
  const archivedRow = (name: string) => screen.getByLabelText(`${name}, archived`)
  const logs = [{ habitId: 'old1', date: D.mon, done: true }, { habitId: 'old1', date: D.tue, done: true }, { habitId: 'old2', date: D.mon, done: true }]

  it('has a visible Select button in the Archived list, and hides the active habits while selecting', async () => {
    await mount(withArchived())
    expect(screen.queryByRole('button', { name: 'Select archived habits' })).toBeNull()
    openArchived()
    fireEvent.click(screen.getByRole('button', { name: 'Select archived habits' }))
    expect(count()).toBe('0 selected')
    expect(screen.queryByText('Read')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull()
    expect(screen.getByText('Tap archived habits to select them.')).toBeTruthy()
    expect(screen.getByRole('toolbar', { name: 'Actions for selected archived habits' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull()
  })

  it('a long press on an archived row starts select mode there', async () => {
    await mount(withArchived())
    openArchived()
    const r = archivedRow('Swim')
    press(r)
    await wait(LONG_PRESS_MS + 60)
    release(r)
    fireEvent.click(r)
    expect(count()).toBe('1 selected')
    expect(archivedRow('Swim').getAttribute('aria-checked')).toBe('true')
  })

  it('Delete stays disabled until something is selected, and Select all picks the archived habits only', async () => {
    await mount(withArchived())
    openArchived()
    fireEvent.click(screen.getByRole('button', { name: 'Select archived habits' }))
    expect((screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }))
    expect(count()).toBe('3 selected')
    expect(screen.getByRole('button', { name: 'Delete 3' })).toBeTruthy()
  })

  it('asks first with exact counts, Cancel changes nothing, and confirming deletes for good', async () => {
    const store = await mount(withArchived(), { logs })
    openArchived()
    fireEvent.click(screen.getByRole('button', { name: 'Select archived habits' }))
    fireEvent.click(archivedRow('Journal')); fireEvent.click(archivedRow('Swim'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete 2' }))
    expect(await screen.findByText('Delete 2 habits for good?')).toBeTruthy()
    expect(screen.getByText(/removes 3 logged days/)).toBeTruthy()
    expect(screen.getByText(/can’t be undone/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByText('Delete 2 habits for good?')).toBeNull())
    expect(habitsOf(store)).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: 'Delete 2' }))
    await screen.findByText('Delete 2 habits for good?')
    fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }))
    expect(await screen.findByText('Deleted 2')).toBeTruthy()
    expect(habitsOf(store).map((h) => h.id).sort()).toEqual(['old3', 'read'])
    expect(store.getSnapshot().data.logs).toEqual([])
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(screen.queryByRole('toolbar')).toBeNull()
  })

  it('names the habit when deleting just one', async () => {
    await mount(withArchived())
    openArchived()
    fireEvent.click(screen.getByRole('button', { name: 'Select archived habits' }))
    fireEvent.click(archivedRow('Chess'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete 1' }))
    expect(await screen.findByText('Delete “Chess” for good?')).toBeTruthy()
  })

  it('mentions finished challenges that keep their result', async () => {
    const done = challenge({ id: 'c1', name: 'Seven', length: 7, habitIds: ['old1'], startsAt: '2026-11-01', completedAt: '2026-11-07' })
    await mount(withArchived(), { challenges: [done] })
    openArchived()
    fireEvent.click(screen.getByRole('button', { name: 'Select archived habits' }))
    fireEvent.click(archivedRow('Journal'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete 1' }))
    expect(await screen.findByText(/keep their result|keep its result|keep it/)).toBeTruthy()
  })

  it('Restore still works per row outside select mode', async () => {
    const store = await mount(withArchived())
    openArchived()
    fireEvent.click(screen.getAllByRole('button', { name: 'Restore' })[0])
    await waitFor(() => expect(habitsOf(store).filter((h) => h.archivedAt)).toHaveLength(2))
  })
})
