// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

const api = (): RowApi => ({ toggle: vi.fn(), complete: vi.fn(), snooze: vi.fn(), setCount: vi.fn(), toggleItem: vi.fn(), start: vi.fn(), pause: vi.fn(), finishTimer: vi.fn(), resetTimer: vi.fn(), skip: vi.fn(), shield: vi.fn(), edit: vi.fn(), tick: vi.fn(), open: vi.fn() })
function rowOf(h: ReturnType<typeof habit>, logs = [] as Parameters<typeof makeCtx>[0]['logs']) {
  const d = { ...emptyData(), habits: [h], logs }
  return buildDay(d, D.fri, D.fri, makeCtx(d)).rows[0]
}
const renderRow = (h: ReturnType<typeof habit>, a: RowApi, p: { nowHour?: number; access?: 'editable' | 'locked' | 'future'; logs?: Parameters<typeof rowOf>[1]; isToday?: boolean; seconds?: number; running?: boolean } = {}) =>
  render(<ul><HabitRow row={rowOf(h, p.logs)} date={D.fri} access={p.access ?? 'editable'} api={a}
    seconds={p.seconds ?? 0} running={p.running ?? false} isToday={p.isToday ?? true} shieldsLeft={2} nowHour={p.nowHour} /></ul>)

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
  rerender(<ul><HabitRow row={rowOf(habit({ name: 'Water', type: 'count', goal: 8 }), [{ habitId: 'h1', date: D.fri, done: false, value: 3 }])} date={D.fri} access="editable" api={a} seconds={0} running={false} isToday shieldsLeft={2} /></ul>)
  fireEvent.click(screen.getByRole('button', { name: 'Remove one from Water' }))
  expect(a.setCount).toHaveBeenLastCalledWith(expect.anything(), 2)
})

it('a checklist expands to today’s items and ticks them', async () => {
  const a = api()
  const h = habit({ name: 'Morning', type: 'checklist', daysMode: 'derived', items: [item('a'), item('mon', [1]), item('fri', [5])] })
  renderRow(h, a)
  expect(screen.queryByRole('checkbox', { name: 'fri' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Morning/ }))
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

it('the long-press menu is also a real button, so keyboard users reach Skip, Shield and Edit', () => {
  const a = api()
  renderRow(habit({ name: 'Read' }), a)
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Read' }))
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  expect(a.skip).toHaveBeenCalledWith(expect.anything(), true)
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Read' }))
  fireEvent.click(screen.getByRole('button', { name: 'Shield, 2 left' }))
  expect(a.shield).toHaveBeenCalledWith(expect.anything(), true)
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Read' }))
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  expect(a.edit).toHaveBeenCalled()
})

it('the menu offers Snooze only for open habits today', () => {
  const a = api()
  const first = renderRow(habit({ name: 'Read', reminder: '10:00' }), a, { nowHour: 9 })
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Read' }))
  fireEvent.click(screen.getByRole('button', { name: /^Snooze 3 hours/ }))
  expect(a.snooze).toHaveBeenCalledWith(expect.anything(), 13)
  first.unmount(); cleanup()
  renderRow(habit({ name: 'Read' }), a, { isToday: false })
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Read' }))
  expect(screen.queryByRole('button', { name: /^Snooze 3 hours/ })).toBeNull()
})

// Row gestures. jsdom has no layout, so these drive the pointer events directly.
const swipe = (el: HTMLElement, dx: number, dy = 0) => {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 200, clientY: 100, button: 0 })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 200 + dx, clientY: 100 + dy })
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 200 + dx, clientY: 100 + dy })
}
const rowBody = () => screen.getByText('Read').closest('[style*="touch-action"]') as HTMLElement

it('dragging right past 90px completes the habit, and the click that follows does nothing', () => {
  const a = api()
  renderRow(habit({ name: 'Read' }), a)
  swipe(rowBody(), 130)
  expect(a.complete).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Read done' }))
  expect(a.toggle).not.toHaveBeenCalled()
})

it('dragging left past 90px snoozes three hours on today', () => {
  const a = api()
  renderRow(habit({ name: 'Read', reminder: '10:00' }), a, { nowHour: 9 })
  swipe(rowBody(), -130)
  expect(a.snooze).toHaveBeenCalledWith(expect.anything(), 13)
})

it('a short drag springs back, and a mostly-vertical drag is left to the page', () => {
  const a = api()
  renderRow(habit({ name: 'Read' }), a)
  swipe(rowBody(), 60)
  swipe(rowBody(), 20, 60)
  expect(a.complete).not.toHaveBeenCalled()
  expect(a.snooze).not.toHaveBeenCalled()
  expect(rowBody().style.transform).toBe('')
})

it('swiping left does nothing on a past day, swiping right still completes', () => {
  const a = api()
  renderRow(habit({ name: 'Read' }), a, { isToday: false })
  swipe(rowBody(), -130)
  expect(a.snooze).not.toHaveBeenCalled()
  swipe(rowBody(), 130)
  expect(a.complete).toHaveBeenCalledTimes(1)
})

it('locked days, done rows and the count stepper never start a swipe', () => {
  const a = api()
  const first = renderRow(habit({ name: 'Read' }), a, { access: 'locked' })
  swipe(rowBody(), 130)
  first.unmount(); cleanup()
  const second = renderRow(habit({ name: 'Read' }), a, { logs: [{ habitId: 'h1', date: D.fri, done: true }] })
  swipe(rowBody(), 130)
  second.unmount(); cleanup()
  renderRow(habit({ name: 'Water', type: 'count', goal: 8 }), a)
  swipe(screen.getByRole('button', { name: 'Add one to Water' }), 130)
  expect(a.complete).not.toHaveBeenCalled()
})

it('holding a row opens the action menu', () => {
  vi.useRealTimers()
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  const a = api()
  renderRow(habit({ name: 'Read' }), a)
  fireEvent.pointerDown(rowBody(), { pointerId: 1, clientX: 200, clientY: 100, button: 0 })
  act(() => { vi.advanceTimersByTime(520) })
  expect(screen.getByRole('dialog', { name: 'Read' })).toBeTruthy()
})

it('the Later list is compact and the first open Now row is the Up next hero', () => {
  const a = api()
  const { container } = render(<ul><HabitRow row={rowOf(habit({ name: 'Read' }))} date={D.fri} access="editable" api={a} seconds={0} running={false} isToday shieldsLeft={2} variant="hero" /></ul>)
  expect(screen.getByText('Up next')).toBeTruthy()
  cleanup()
  render(<ul><HabitRow row={rowOf(habit({ name: 'Read' }))} date={D.fri} access="editable" api={a} seconds={0} running={false} isToday shieldsLeft={2} variant="compact" /></ul>)
  expect(screen.queryByText('Up next')).toBeNull()
  expect(container).toBeTruthy()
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

it('with seven habits it groups into Now, a flat Later today and a hidden Done, with a season card and the Yesterday pill', async () => {
  await mountToday('full')
  expect(screen.getByRole('region', { name: 'Now' })).toBeTruthy()
  const later = within(screen.getByRole('region', { name: 'Later today' }))
  expect(later.getByText('Read 10 pages')).toBeTruthy()
  expect(later.queryByText(/^Evening$/)).toBeNull()
  expect(screen.getByText('30-day sprint')).toBeTruthy()
  expect(screen.getByRole('button', { name: /Yesterday, 2 open/ })).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Done' })).toBeNull()
})

it('the first open habit in Now is the single Up next hero, inside the list', async () => {
  await mountToday('short')
  expect(screen.getAllByText('Up next')).toHaveLength(1)
  const hero = screen.getByText('Up next').closest('li')!
  expect(within(hero).getByText('Morning routine')).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Next up' })).toBeNull()
  expect(screen.getAllByText('Morning routine')).toHaveLength(1)
})

it('completing a habit updates the card, then the row sinks into Done', async () => {
  await mountToday('full')
  expect(screen.getByRole('progressbar', { name: 'Today’s progress' }).getAttribute('aria-valuenow')).toBe('0')
  fireEvent.click(screen.getByRole('button', { name: 'Add one to Drink water' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Workout done' }))
  expect(screen.queryByRole('region', { name: 'Done' })).toBeNull()
  await waitFor(() => expect(screen.getByRole('button', { name: /Done/ }).getAttribute('aria-expanded')).toBe('false'), { timeout: 2000 })
  fireEvent.click(screen.getByRole('button', { name: /Done/ }))
  await waitFor(() => expect(within(screen.getByRole('region', { name: 'Done' })).getByText('Workout')).toBeTruthy())
  expect(Number(screen.getByRole('progressbar', { name: 'Today’s progress' }).getAttribute('aria-valuenow'))).toBeGreaterThan(0)
})

it('skipping shows a toast with Undo, and Undo brings the habit back', async () => {
  const { store } = await mountToday('short')
  fireEvent.click(within(screen.getByText('Read 10 pages').closest('li')!).getByRole('button', { name: 'More actions for Read 10 pages' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Skip' }))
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
  fireEvent.click(screen.getByRole('button', { name: /Done/ }))
  await waitFor(() => expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0))
  expect((screen.getAllByRole('checkbox')[0] as HTMLButtonElement).disabled).toBe(true)
})

it('a finished habit flies to the Done header and the header pulses', async () => {
  const animate = vi.fn((..._a: unknown[]) => ({} as Animation))
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, writable: true, value: animate })
  try {
    await mountToday('full')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Workout done' }))
    await waitFor(() => expect(animate.mock.calls.some((c) => (c[0] as unknown[] | undefined)?.length === 3)).toBe(true), { timeout: 2000 })
    expect(animate.mock.calls.length).toBeGreaterThan(0)
  } finally { delete (HTMLElement.prototype as unknown as Record<string, unknown>).animate }
})

it('after 6 pm the Today card says how many are left to keep the streak', async () => {
  vi.setSystemTime(new Date('2026-12-04T19:00:00'))
  await mountToday('full')
  expect(screen.queryByText(/finish \d+ more to keep it/)).toBeTruthy()
})

it('the Up next border is drawn on the rounded outer box, so its corners are not clipped', () => {
  render(<ul><HabitRow row={rowOf(habit({ name: 'Read' }))} date={D.fri} access="editable" api={api()} seconds={0} running={false} isToday shieldsLeft={2} variant="hero" /></ul>)
  const outer = screen.getByText('Read').closest('[style*="touch-action"]') as HTMLElement
  expect(outer.className).toContain('rounded-[20px]')
  expect(outer.className).toContain('box-shadow:inset')
  expect(outer.firstElementChild!.innerHTML).not.toContain('box-shadow')
})

it('each habit tile uses the habit’s own colour', () => {
  render(<ul><HabitRow row={rowOf(habit({ name: 'Read', hue: 330 }))} date={D.fri} access="editable" api={api()} seconds={0} running={false} isToday shieldsLeft={2} /></ul>)
  const tile = screen.getByText('Read').closest('li')!.querySelector('span[aria-hidden="true"]') as HTMLElement
  expect(tile.getAttribute('style')).toContain('330')
})
