// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DigitRoll } from '../src/components/DigitRoll'
import { GoalLine } from '../src/components/GoalLine'
import { ToastProvider } from '../src/components/Toast'
import { HabitRow, type RowApi } from '../src/app/today/HabitRow'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { buildDay, makeCtx } from '../src/domain/today'
import { emptyData } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { sampleData } from '../src/state/samples'
import { Store } from '../src/state/store'
import { D, habit, item } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers() })

const api = (): RowApi => ({ toggle: vi.fn(), setCount: vi.fn(), toggleItem: vi.fn(), start: vi.fn(), pause: vi.fn(), finishTimer: vi.fn(), resetTimer: vi.fn(), skip: vi.fn(), shield: vi.fn(), edit: vi.fn(), tick: vi.fn() })
function rowOf(h: ReturnType<typeof habit>, logs = [] as Parameters<typeof makeCtx>[0]['logs']) {
  const d = { ...emptyData(), habits: [h], logs }
  return buildDay(d, D.fri, D.fri, makeCtx(d)).rows[0]
}
const renderRow = (h: ReturnType<typeof habit>, a: RowApi, p: { access?: 'editable' | 'locked' | 'future'; logs?: Parameters<typeof rowOf>[1]; isToday?: boolean; seconds?: number; running?: boolean } = {}) =>
  render(<ul><HabitRow row={rowOf(h, p.logs)} date={D.fri} access={p.access ?? 'editable'} open={null} onOpen={() => {}} api={a}
    seconds={p.seconds ?? 0} running={p.running ?? false} isToday={p.isToday ?? true} shieldsLeft={2} /></ul>)

it('DigitRoll gives screen readers the plain number', () => {
  render(<DigitRoll value={128} />)
  expect(screen.getByText('128')).toBeTruthy()
})

it('GoalLine reports its progress as a progressbar', () => {
  render(<GoalLine value={0.4} label="Today" />)
  expect(screen.getByRole('progressbar', { name: 'Today' }).getAttribute('aria-valuenow')).toBe('40')
})

it('a done habit toggles from its check circle and shows the caption', () => {
  const a = api()
  renderRow(habit({ name: 'Read', reminder: '20:30' }), a)
  expect(screen.getByText('8:30 PM')).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Read done' }))
  expect(a.toggle).toHaveBeenCalled()
})

it('a finished habit says so and offers to undo', () => {
  renderRow(habit({ name: 'Read' }), api(), { logs: [{ habitId: 'h1', date: D.fri, done: true }] })
  expect(screen.getByRole('checkbox', { name: 'Read, done. Mark not done' }).getAttribute('aria-checked')).toBe('true')
})

it('a count habit steps up and down, and cannot go below zero', () => {
  const a = api()
  const { rerender } = renderRow(habit({ name: 'Water', type: 'count', goal: 8 }), a)
  const minus = screen.getByRole('button', { name: 'Remove one from Water' }) as HTMLButtonElement
  expect(minus.disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Add one to Water' }))
  expect(a.setCount).toHaveBeenCalledWith(expect.anything(), 1)
  rerender(<ul><HabitRow row={rowOf(habit({ name: 'Water', type: 'count', goal: 8 }), [{ habitId: 'h1', date: D.fri, done: false, value: 3 }])} date={D.fri} access="editable" open={null} onOpen={() => {}} api={a} seconds={0} running={false} isToday shieldsLeft={2} /></ul>)
  fireEvent.click(screen.getByRole('button', { name: 'Remove one from Water' }))
  expect(a.setCount).toHaveBeenLastCalledWith(expect.anything(), 2)
})

it('a checklist expands to today’s items and ticks them', async () => {
  const a = api()
  const h = habit({ name: 'Morning', type: 'checklist', daysMode: 'derived', items: [item('a'), item('mon', [1]), item('fri', [5])] })
  renderRow(h, a)
  expect(screen.queryByRole('checkbox', { name: 'fri' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Morning/ }))
  expect(await screen.findByRole('checkbox', { name: 'fri' })).toBeTruthy()
  expect(screen.queryByRole('checkbox', { name: 'mon' })).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: 'a' }))
  expect(a.toggleItem).toHaveBeenCalledWith(expect.anything(), 'a')
})

it('a timer starts from its pill, shows time left while running, and is disabled on other days', () => {
  const a = api()
  const h = habit({ name: 'Focus', type: 'timer', minutes: 25 })
  const first = renderRow(h, a)
  fireEvent.click(screen.getByRole('button', { name: 'Start Focus' }))
  expect(a.start).toHaveBeenCalled()
  first.unmount()
  renderRow(h, a, { running: true, seconds: 60 })
  expect(screen.getByRole('button', { name: 'Pause Focus, 24:00 left' })).toBeTruthy()
  cleanup()
  renderRow(h, a, { isToday: false })
  expect((screen.getByRole('button', { name: 'Start Focus' }) as HTMLButtonElement).disabled).toBe(true)
})

it('a stopwatch counts up and can be marked done manually', () => {
  const a = api()
  const h = habit({ name: 'Open focus', type: 'timer', timerMode: 'stopwatch', minutes: 25 })
  renderRow(h, a, { running: true, seconds: 75 })
  expect(screen.getByRole('button', { name: 'Pause Open focus, 1:15 elapsed' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Done' }))
  expect(a.finishTimer).toHaveBeenCalledWith(expect.anything())
})

it('locked days cannot be changed', () => {
  renderRow(habit({ name: 'Read' }), api(), { access: 'locked' })
  expect((screen.getByRole('checkbox', { name: 'Mark Read done' }) as HTMLButtonElement).disabled).toBe(true)
})

it('swipe actions are real buttons that keyboard users can reach', () => {
  const a = api()
  renderRow(habit({ name: 'Read' }), a)
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  expect(a.skip).toHaveBeenCalledWith(expect.anything(), true)
  fireEvent.click(screen.getByRole('button', { name: 'Shield, 2 left' }))
  expect(a.shield).toHaveBeenCalledWith(expect.anything(), true)
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  expect(a.edit).toHaveBeenCalled()
})

// Integration: the real screen over a real store, at 09:00 on a Friday.
let n = 0
async function mountToday(kind: 'short' | 'full' | 'none' = 'full') {
  const db = new TelosDB(`ui-${n++}`)
  const data = kind === 'none' ? emptyData() : sampleData(kind, D.fri)
  await replaceAll(db, data)
  const store = new Store(db, data)
  const onCreate = vi.fn()
  render(<ToastProvider><TodayScreen store={store} goTo={() => {}} onCreate={onCreate} onEdit={() => {}} /></ToastProvider>)
  return { store, onCreate }
}
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T09:00:00')) })

it('shows the empty state until there is a habit', async () => {
  const { onCreate } = await mountToday('none')
  fireEvent.click(screen.getByRole('button', { name: 'Create habit' }))
  expect(onCreate).toHaveBeenCalled()
})

it('with seven habits it groups into Now, Later today and Done, with a season card and the Yesterday pill', async () => {
  await mountToday('full')
  expect(screen.getByRole('region', { name: 'Now' })).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Later today' })).getByText(/Evening/)).toBeTruthy()
  expect(screen.getByText('30-day sprint')).toBeTruthy()
  expect(screen.getByRole('button', { name: /Yesterday, 2 open/ })).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Done' })).toBeNull()
})

it('with four habits it is one list with no section headings', async () => {
  await mountToday('short')
  expect(screen.queryByRole('region', { name: 'Now' })).toBeNull()
  // One of the four sits in the next-up card, so the list holds the other three.
  expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(3)
})

it('shows the nearest open habit as one next-up card with a one-tap action, and not again in the list', async () => {
  await mountToday('short')
  const card = screen.getByRole('region', { name: 'Next up' })
  const name = within(card).getByRole('heading').textContent!
  expect(within(card).getAllByRole('button').length).toBe(1)
  expect(screen.getAllByText(name).length).toBe(1)
})

it('completing a habit updates the card, then the row sinks into Done', async () => {
  await mountToday('full')
  expect(screen.getByRole('progressbar', { name: 'Today’s progress' }).getAttribute('aria-valuenow')).toBe('0')
  fireEvent.click(screen.getByRole('button', { name: 'Add one to Drink water' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Workout done' }))
  expect(screen.queryByRole('region', { name: 'Done' })).toBeNull()
  await waitFor(() => expect(within(screen.getByRole('region', { name: 'Done' })).getByText('Workout')).toBeTruthy(), { timeout: 2000 })
  expect(Number(screen.getByRole('progressbar', { name: 'Today’s progress' }).getAttribute('aria-valuenow'))).toBeGreaterThan(0)
})

it('skipping shows a toast with Undo, and Undo brings the habit back', async () => {
  const { store } = await mountToday('short')
  fireEvent.click(within(screen.getByText('Read 10 pages').closest('li')!).getByRole('button', { name: 'Skip' }))
  expect(store.getSnapshot().data.logs.some((l) => l.habitId === 'read' && l.date === D.fri && l.skipped)).toBe(true)
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(store.getSnapshot().data.logs.some((l) => l.habitId === 'read' && l.date === D.fri)).toBe(false)
})

it('the Yesterday pill and the chevrons change the day, and Today brings you back', async () => {
  await mountToday('full')
  fireEvent.click(screen.getByRole('button', { name: /Yesterday, 2 open/ }))
  await waitFor(() => expect(screen.getByText(/Yesterday · 3 December/)).toBeTruthy())
  fireEvent.click(screen.getByRole('button', { name: 'Back to today' }))
  await waitFor(() => expect(screen.getByRole('button', { name: /Friday, 4 December/ })).toBeTruthy())
})

it('a day more than a week back is read-only', async () => {
  await mountToday('short')
  for (let i = 0; i < 9; i++) fireEvent.click(screen.getByRole('button', { name: /^Previous day/ }))
  await waitFor(() => expect(screen.getByText(/more than 7 days back/)).toBeTruthy())
  expect((screen.getAllByRole('checkbox')[0] as HTMLButtonElement).disabled).toBe(true)
})
