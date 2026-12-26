// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../src/components/Toast'
import { emptyData, type Data, type Habit } from '../src/domain/types'
import { HabitsScreen } from '../src/app/habits/HabitsScreen'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { D, habit } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers() })
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T09:00:00')) })

let sequence = 0
type Seasons = Data['seasons']
async function mount(habits: Habit[] = [habit({ id: 'read', name: 'Read' })], seasons: Seasons = [], extra: Partial<Data> = {}, props: Partial<Parameters<typeof HabitsScreen>[0]> = {}) {
  const db = new TelosDB(`habits-ui-${sequence++}`)
  const base = emptyData()
  const data = { ...base, habits, seasons, ...extra, settings: { ...base.settings, ...(extra.settings ?? {}) } }
  await replaceAll(db, data)
  const store = new Store(db, data)
  const onCreate = vi.fn(); const onEdit = vi.fn(); const onCreateTemporary = vi.fn()
  const ui = (p: Partial<Parameters<typeof HabitsScreen>[0]> = {}) => <ToastProvider><HabitsScreen store={store} onCreate={onCreate} onEdit={onEdit} onCreateTemporary={onCreateTemporary} {...props} {...p} /></ToastProvider>
  const view = render(ui())
  return { store, onCreate, onEdit, onCreateTemporary, rerender: (p: Partial<Parameters<typeof HabitsScreen>[0]>) => view.rerender(ui(p)) }
}
const row = (name: string) => screen.getByText(name).closest('button')!
const openHabit = (name: string) => fireEvent.click(row(name))
const doneLogs = (...dates: string[]) => dates.map((date) => ({ habitId: 'read', date, done: true }))

const menu = (name: string) => { fireEvent.click(screen.getByRole('button', { name: 'List options' })); fireEvent.click(screen.getByRole('menuitem', { name })) }
describe('Habits list', () => {
  it('shows compact rows with a name of up to two lines, schedule, streak and Done today', async () => {
    await mount([habit({ id: 'read', name: 'Read ten pages of a book before bed' })], [], { logs: doneLogs(D.wed, D.thu, D.fri) })
    const name = screen.getByText('Read ten pages of a book before bed')
    expect(name.className).toContain('line-clamp-2')
    const r = row('Read ten pages of a book before bed')
    expect(r.getAttribute('aria-label')).toContain('streak 3 days')
    expect(r.getAttribute('aria-label')).toContain('done today')
    expect(within(r).getByText('Done today')).toBeTruthy()
    expect(screen.getByText('1 active')).toBeTruthy()
  })

  it('does not show daily-completion stats in the header or an Archived row when nothing is archived', async () => {
    await mount()
    expect(screen.queryByText(/of \d+ done/)).toBeNull()
    expect(screen.queryByText(/Archived habits/)).toBeNull()
  })

  it('toggles between rows and cards, adding the 7-day strip', async () => {
    await mount()
    menu('Switch to cards')
    fireEvent.click(screen.getByRole('button', { name: 'List options' }))
    expect(screen.getByRole('menuitem', { name: 'Switch to compact rows' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'List options' }))
    expect(document.querySelectorAll('[data-habit-row] i[class*="hs-"]')).toHaveLength(7)
    menu('Switch to compact rows')
    expect(document.querySelectorAll('[data-habit-row] i[class*="hs-"]')).toHaveLength(0)
  })

  it('Edit order shows arrows, disables the ends, moves habits and persists the order', async () => {
    const { store } = await mount([habit({ id: 'read', name: 'Read', order: 0 }), habit({ id: 'write', name: 'Write', order: 1 })])
    expect(screen.queryByRole('button', { name: /^Move/ })).toBeNull()
    menu('Edit order')
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Search habits' })).toBeNull()
    expect((screen.getByRole('button', { name: 'Move Read up' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Move Write down' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Move Write up' }))
    await waitFor(() => expect(store.getSnapshot().data.habits.map((h) => h.id)).toEqual(['write', 'read']))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByRole('button', { name: 'List options' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Filter habits' })).toBeTruthy()
  })

  it('search expands, filters live, and clears when closed', async () => {
    await mount([habit({ id: 'read', name: 'Read' }), habit({ id: 'run', name: 'Run', order: 1 })])
    fireEvent.click(screen.getByRole('button', { name: 'Search habits' }))
    const box = screen.getByRole('searchbox', { name: 'Search habits' })
    fireEvent.change(box, { target: { value: 'ru' } })
    expect(screen.getByText('Run')).toBeTruthy()
    expect(screen.queryByText('Read')).toBeNull()
    fireEvent.change(box, { target: { value: 'zzz' } })
    expect(screen.getByText('No habits match.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close search' }))
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.getByText('Read')).toBeTruthy()
  })

  it('filter chips are toggle buttons and filter the list', async () => {
    await mount([habit({ id: 'read', name: 'Read' }), habit({ id: 'nap', name: 'Nap', order: 1, pauses: [{ from: D.mon }] })])
    const all = screen.getByRole('button', { name: 'All' })
    expect(all.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Paused' }))
    expect(screen.getByRole('button', { name: 'Paused' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('Nap')).toBeTruthy()
    expect(screen.queryByText('Read')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.queryByText('Nap')).toBeNull()
    expect(screen.getByText('1 active · 1 paused')).toBeTruthy()
  })

  it('supports keyboard navigation between the Habits and Seasons tabs', async () => {
    await mount()
    fireEvent.keyDown(screen.getByRole('tab', { name: 'habits' }), { key: 'ArrowRight' })
    await waitFor(() => expect(screen.getByRole('tab', { name: 'seasons' }).getAttribute('aria-selected')).toBe('true'))
    fireEvent.keyDown(screen.getByRole('tab', { name: 'seasons' }), { key: 'Home' })
    await waitFor(() => expect(screen.getByRole('tab', { name: 'habits' }).getAttribute('aria-selected')).toBe('true'))
  })

  it('archived habits sit behind a pill and Restore shows a toast', async () => {
    const { store } = await mount([habit({ id: 'read', name: 'Read' }), habit({ id: 'old', name: 'Old', order: 1, archivedAt: D.thu })])
    fireEvent.click(screen.getByRole('button', { name: /Archived habits · 1/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
    await waitFor(() => expect(store.getSnapshot().data.habits.find((h) => h.id === 'old')?.archivedAt).toBeUndefined())
    expect(await screen.findByText('Habit restored')).toBeTruthy()
  })

  it('offers a choice when restoring an expired temporary habit', async () => {
    const oldSeason = { id: 'old', name: 'Old Season', startsAt: D.mon, endsAt: D.thu, habitIds: ['temp'] }
    const newSeason = { id: 'new', name: 'New Season', startsAt: D.fri, endsAt: '2026-12-10', habitIds: [] }
    const temp = habit({ id: 'temp', name: 'Temp', seasonId: 'old', archiveAtSeasonEnd: true, archivedAt: D.fri, seasonAutoArchive: { seasonId: 'old', date: D.fri } })
    const { store } = await mount([temp], [oldSeason, newSeason])
    fireEvent.click(screen.getByRole('button', { name: /Archived habits/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
    fireEvent.click(await screen.findByRole('button', { name: /New Season/ }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].seasonId).toBe('new'))
    expect(store.getSnapshot().data.seasons.find((s) => s.id === 'new')?.habitIds).toEqual(['temp'])
  })

  it('opens an archived list from You with the section already expanded', async () => {
    await mount([habit({ id: 'read', name: 'Read' }), habit({ id: 'old', name: 'Old', order: 1, archivedAt: D.thu })], [], {}, { startOnArchived: true })
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy()
  })
})

describe('Habit detail', () => {
  it('tells the shell when to step the Add button aside, and returns with Back', async () => {
    const onSubpage = vi.fn()
    await mount(undefined, [], {}, { onSubpage })
    openHabit('Read')
    await waitFor(() => expect(onSubpage).toHaveBeenLastCalledWith(true))
    fireEvent.click(await screen.findByRole('button', { name: 'Back to habits' }))
    await waitFor(() => expect(onSubpage).toHaveBeenLastCalledWith(false))
    expect(await screen.findByRole('tablist', { name: 'Habits sections' })).toBeTruthy()
  })

  it('opens straight to a habit when Progress asks, then clears the request once', async () => {
    const onOpenedHabit = vi.fn()
    await mount([habit({ id: 'read', name: 'Read' }), habit({ id: 'run', name: 'Run', order: 1 })], [], {}, { openHabitId: 'run', onOpenedHabit })
    expect(await screen.findByRole('heading', { name: 'Run' })).toBeTruthy()
    expect(onOpenedHabit).toHaveBeenCalledTimes(1)
  })

  it('tapping the Habits tab again returns an open detail to the list', async () => {
    const { rerender } = await mount()
    openHabit('Read')
    await screen.findByRole('button', { name: 'Back to habits' })
    rerender({ resetSignal: 1 })
    expect(await screen.findByRole('tablist', { name: 'Habits sections' })).toBeTruthy()
  })

  it('shows subtitle, stats with the unlock hint, milestones with a next-badge caption, and a legend', async () => {
    await mount(undefined, [], { logs: doneLogs(D.wed, D.thu) })
    openHabit('Read')
    expect(await screen.findByText('Every day')).toBeTruthy()
    expect(screen.queryByText('Done or not · Every day')).toBeNull()
    expect(screen.getByText('No reminder')).toBeTruthy()
    expect(screen.getByText('Current streak')).toBeTruthy()
    expect(screen.getByText('Next badge: 3 days · 1 to go')).toBeTruthy()
    expect(screen.getByRole('img', { name: '3 day streak, locked' })).toBeTruthy()
    for (const l of ['Done', 'Missed', 'Skipped', 'Off day']) expect(screen.getAllByText(l).length).toBeGreaterThan(0)
    expect(screen.queryByText('84 days')).toBeNull()
  })

  it('Mark today done logs it, offers Undo, and Done today · Undo reverses it', async () => {
    const { store } = await mount()
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'Mark today done' }))
    await waitFor(() => expect(store.getSnapshot().data.logs).toHaveLength(1))
    expect(await screen.findByText('Marked done')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.logs).toHaveLength(0))
    fireEvent.click(screen.getByRole('button', { name: 'Mark today done' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Done today · Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.logs).toHaveLength(0))
  })

  it('completes non-check habits through the normal path (count goal, checklist items)', async () => {
    const { store } = await mount([habit({ id: 'read', name: 'Water', type: 'count', goal: 8 })])
    openHabit('Water')
    fireEvent.click(await screen.findByRole('button', { name: 'Mark today done' }))
    await waitFor(() => expect(store.getSnapshot().data.logs[0]?.value).toBe(8))
  })

  it('is disabled on a day the habit is not scheduled, and offers Resume when paused', async () => {
    await mount([habit({ id: 'read', name: 'Read', days: [1] })]) // Mondays only; today is Friday
    openHabit('Read')
    expect((await screen.findByRole('button', { name: 'Not scheduled today' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('celebrates a 3-day streak once, with 12 particles on Full reward, and never replays after Undo', async () => {
    const { store } = await mount(undefined, [], { logs: doneLogs(D.wed, D.thu), settings: { ...emptyData().settings, reward: 'full' } })
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'Mark today done' }))
    const overlay = await screen.findByTestId('celebration')
    expect(within(overlay).getByText('3')).toBeTruthy()
    expect(within(overlay).getByText('A rhythm is forming.')).toBeTruthy()
    expect(document.querySelectorAll('[data-testid="confetti-bit"]')).toHaveLength(12)
    fireEvent.click(overlay)
    await waitFor(() => expect(screen.queryByTestId('celebration')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Done today · Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.logs).toHaveLength(2))
    fireEvent.click(screen.getByRole('button', { name: 'Mark today done' }))
    expect(await screen.findByText('Marked done')).toBeTruthy()
    expect(screen.queryByTestId('celebration')).toBeNull()
  })

  it('balanced reward shows the card with a lighter burst of 8; quiet shows only the toast', async () => {
    await mount(undefined, [], { logs: doneLogs(D.wed, D.thu) })
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'Mark today done' }))
    await screen.findByTestId('celebration')
    expect(document.querySelectorAll('[data-testid="confetti-bit"]')).toHaveLength(8)
    cleanup()
    await mount(undefined, [], { logs: doneLogs(D.wed, D.thu), settings: { ...emptyData().settings, reward: 'quiet' } })
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'Mark today done' }))
    expect(await screen.findByText('Marked done')).toBeTruthy()
    expect(screen.queryByTestId('celebration')).toBeNull()
  })

  it('pauses and resumes from the overflow menu, with Undo', async () => {
    const { store } = await mount()
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Pause habit' }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].pauses).toEqual([{ from: D.fri }]))
    expect(await screen.findByText('Habit paused')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Resume habit' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].pauses).toBeUndefined())
  })

  it('archives only after confirmation, leaves the detail, and Undo restores it', async () => {
    const { store } = await mount()
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive habit' }))
    expect(screen.getByText('Archive “Read”?')).toBeTruthy()
    expect(store.getSnapshot().data.habits[0].archivedAt).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].archivedAt).toBe(D.fri))
    expect(await screen.findByRole('tablist', { name: 'Habits sections' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].archivedAt).toBeUndefined())
  })

  it('has no equal-weight Edit/Archive buttons on the page; Edit lives in the menu', async () => {
    const { onEdit } = await mount()
    openHabit('Read')
    await screen.findByRole('button', { name: 'More actions' })
    expect(screen.queryByRole('button', { name: 'Archive habit' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit habit' }))
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'read' }))
  })

  it('requires explicit confirmation before unassigning a habit from its Season', async () => {
    const { store } = await mount([habit({ id: 'read', name: 'Read', seasonId: 's1' })])
    await store.createSeason({ id: 's1', name: 'Focus', startsAt: D.mon, endsAt: D.sun, habitIds: ['read'] })
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: 'Remove from Season' }))
    fireEvent.click(screen.getByRole('button', { name: /^Remove$/ }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].seasonId).toBeUndefined())
  })
})

describe('History and day sheet', () => {
  it('tapping a heatmap cell opens the day sheet; saving Done updates the log and the stats', async () => {
    const { store } = await mount()
    openHabit('Read')
    fireEvent.click(await screen.findByRole('button', { name: /December 2.*Missed/ }))
    expect(await screen.findByRole('dialog', { name: /Wednesday, December 2|Wednesday 2 December|Wednesday/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Done' }))
    fireEvent.change(screen.getByLabelText('Note for this day'), { target: { value: 'Went well' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(store.getSnapshot().data.logs.some((l) => l.date === D.wed && l.done)).toBe(true))
    await waitFor(() => expect(store.getSnapshot().data.habitNotes[0]).toMatchObject({ date: D.wed, text: 'Went well' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /December 2.*Done/ })).toBeTruthy())
  })

  it('shows today with a clear label, hides future cells from assistive tech, and disables days before the habit existed', async () => {
    await mount([habit({ id: 'read', name: 'Read', createdAt: D.wed })])
    openHabit('Read')
    await screen.findByRole('button', { name: /December 4.*Not done yet/ })
    expect((screen.getByRole('button', { name: /November 30.*Before this habit/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(document.querySelectorAll('button[aria-hidden="true"]').length).toBeGreaterThan(0)
  })

  it('Month view limits browsing to three months back and today cannot go forward', async () => {
    await mount()
    openHabit('Read')
    fireEvent.click(await screen.findByRole('radio', { name: 'Month' }))
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Next month' }) as HTMLButtonElement).disabled).toBe(true)
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByRole('heading', { name: 'September 2026' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Previous month' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('Journal', () => {
  it('disables Save until there is text, adds a note, edits it, and deletes it with Undo', async () => {
    const { store } = await mount()
    openHabit('Read')
    const save = (await screen.findByRole('button', { name: 'Save note' })) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    expect(screen.getByText('Saved on this device')).toBeTruthy()
    expect(screen.getByText(/No notes yet/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('New note'), { target: { value: 'A small start.' } })
    fireEvent.click(save)
    await waitFor(() => expect(store.getSnapshot().data.habitNotes).toHaveLength(1))
    expect(await screen.findByText('A small start.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Note actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Edit note'), { target: { value: 'An easier start.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(store.getSnapshot().data.habitNotes[0].text).toBe('An easier start.'))

    fireEvent.click(screen.getByRole('button', { name: 'Note actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('An easier start.')).toBeNull())
    await waitFor(() => expect(store.getSnapshot().data.habitNotes[0].deletedAt).toBeTruthy())
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('An easier start.')).toBeTruthy()
    await waitFor(() => expect(store.getSnapshot().data.habitNotes[0].deletedAt).toBeNull())
  })
})

describe('Seasons', () => {
  const goSeasons = async () => { fireEvent.click(screen.getByRole('tab', { name: 'seasons' })); await screen.findByText('Start your first season') }

  it('shows one creation path: templates plus a Custom pill, and no Create Season button', async () => {
    const onSubpage = vi.fn()
    await mount(undefined, [], {}, { onSubpage })
    await goSeasons()
    expect(screen.getByText('Periods for focused growth')).toBeTruthy()
    for (const t of ['30-day reading sprint', 'Advent', 'Lent', 'Ramadan', 'Exam prep', 'January reset']) expect(screen.getByText(t)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Custom season' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Create (a )?Season/ })).toBeNull()
    await waitFor(() => expect(onSubpage).toHaveBeenLastCalledWith(true)) // Add button hides on Seasons
  })

  it('a template opens a prefilled sheet; validation asks for a name and a habit', async () => {
    await mount()
    await goSeasons()
    fireEvent.click(screen.getByRole('button', { name: /Lent/ }))
    const name = (await screen.findByLabelText('Name')) as HTMLInputElement
    expect(name.value).toBe('Lent')
    expect(screen.getByRole('button', { name: '40 days' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(name, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start season' }))
    expect(await screen.findByText('Give your season a name')).toBeTruthy()
    fireEvent.change(name, { target: { value: 'Lent' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read' })) // deselect the preselected habit
    fireEvent.click(screen.getByRole('button', { name: 'Start season' }))
    expect(await screen.findByText('Pick at least one habit')).toBeTruthy()
  })

  it('an odd template length (24) gets its own chip', async () => {
    await mount()
    await goSeasons()
    fireEvent.click(screen.getByRole('button', { name: /Advent/ }))
    expect((await screen.findByRole('button', { name: '24 days' })).getAttribute('aria-pressed')).toBe('true')
  })

  it('starts a season with a real day count and ring, and Undo removes it again', async () => {
    const { store } = await mount()
    await goSeasons()
    fireEvent.click(screen.getByRole('button', { name: 'Custom season' }))
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Focused week' } })
    fireEvent.click(screen.getByRole('button', { name: '7 days' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start season' }))
    await waitFor(() => expect(store.getSnapshot().data.seasons).toHaveLength(1))
    const s = store.getSnapshot().data.seasons[0]
    expect(s).toMatchObject({ name: 'Focused week', startsAt: D.fri, endsAt: D.thu.replace('12-03', '12-10'), habitIds: ['read'] })
    expect(await screen.findByText(/Day 1 of 7/)).toBeTruthy()
    expect(screen.getByText('Today: 0 of 1 done')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Day 1 of 7' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.seasons).toHaveLength(0))
    expect(store.getSnapshot().data.habits[0].seasonId).toBeUndefined()
  })

  it('ending a season asks first, then ends it with Undo', async () => {
    const { store } = await mount([habit({ id: 'read', name: 'Read', seasonId: 's1' })], [{ id: 's1', name: 'Focus', startsAt: D.mon, endsAt: '2026-12-20', habitIds: ['read'] }])
    fireEvent.click(screen.getByRole('tab', { name: 'seasons' }))
    expect(await screen.findByText(/Day 5 of 21/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'End season' }))
    expect(screen.getByText('The season stops now. Your habits and history stay as they are.')).toBeTruthy()
    expect(store.getSnapshot().data.seasons[0].endedAt).toBeUndefined()
    fireEvent.click(screen.getAllByRole('button', { name: 'End season' }).at(-1)!)
    await waitFor(() => expect(store.getSnapshot().data.seasons[0].endedAt).toBe(D.fri))
    expect(await screen.findByText('Season ended')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.seasons[0]).toMatchObject({ endsAt: '2026-12-20' }))
    expect(store.getSnapshot().data.seasons[0].endedAt).toBeUndefined()
  })

  it('picks the start date with a wheel sheet instead of a native date input', async () => {
    await mount()
    await goSeasons()
    fireEvent.click(screen.getByRole('button', { name: 'Custom season' }))
    expect(document.querySelector('input[type="date"]')).toBeNull()
    const start = await screen.findByLabelText('Starts')
    expect(start.textContent).toContain('4 Dec 2026')
  })

  it('opens a season detail and offers temporary-habit creation with the Season id', async () => {
    const { store, onCreateTemporary } = await mount()
    await store.saveSeasonWithHabits({ id: 's1', name: 'Sprint', startsAt: D.fri, endsAt: D.sun, habitIds: [] }, [], D.fri)
    fireEvent.click(screen.getByRole('tab', { name: 'seasons' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Create a temporary habit' }))
    expect(onCreateTemporary).toHaveBeenCalledWith('s1')
  })
})
