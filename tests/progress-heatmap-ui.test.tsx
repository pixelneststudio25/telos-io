// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProgressScreen } from '../src/app/progress/ProgressScreen'
import { ProgressSkeleton } from '../src/components/Skeleton'
import { D, dataWith, doneLogs, habit } from './helpers'

afterEach(cleanup)
const TODAY = D.fri

const A = habit({ id: 'a', name: 'Read', createdAt: '2026-11-01' })
const B = habit({ id: 'b', name: 'Run', createdAt: '2026-11-01', order: 1, icon: 'book' })
const data = () => dataWith({
  habits: [B, A],
  logs: [...doneLogs('a', D.mon, D.tue, D.wed, D.thu, TODAY), ...doneLogs('b', D.wed, D.thu)],
  notes: [{ date: D.thu, text: 'Felt slow but showed up' }],
  habitNotes: [{ id: 'n1', habitId: 'a', date: D.thu, text: 'Chapter 3', createdAt: '2026-12-03T08:00:00', updatedAt: '2026-12-03T08:00:00' }],
})

const show = (d = data(), onOpenHabit = vi.fn()) => ({ onOpenHabit, ...render(<ProgressScreen goTo={vi.fn()} data={d} today={TODAY} onOpenHabit={onOpenHabit} />) })
const cell = (date: string) => document.querySelector<HTMLButtonElement>(`[data-testid="progress-heatmap"] [data-date="${date}"]`)!

describe('Heatmap', () => {
  it('draws 82 day buttons (no future days), one tab stop, today marked', () => {
    show()
    const grid = screen.getByTestId('progress-heatmap')
    const buttons = within(grid).getAllByRole('button')
    expect(buttons).toHaveLength(82)
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([cell(TODAY)])
    expect(within(grid).getByRole('group').getAttribute('aria-label')).toMatch(/12 weeks/)
  })

  it('earns gold only on a day with every habit done', () => {
    show()
    expect(cell(D.wed).dataset.state).toBe('perfect')
    expect(cell(D.tue).dataset.state).toBe('some')
    expect(cell(D.wed).getAttribute('aria-label')).toMatch(/Every habit done/)
    expect(cell(D.tue).getAttribute('aria-label')).toMatch(/1 of 2 done/)
  })

  it('opens a popover (not a toast) with the date, tally and notes, and moves focus into it', async () => {
    show()
    await userEvent.click(cell(D.thu))
    const pop = await screen.findByRole('dialog', { name: /Dec 3/ })
    expect(within(pop).getByText('Every habit done.')).toBeTruthy()
    expect(within(pop).getByText('Felt slow but showed up')).toBeTruthy()
    expect(within(pop).getByText('Chapter 3')).toBeTruthy()
    expect(within(pop).getByText('Read')).toBeTruthy()
    expect(screen.queryByRole('status', { name: /toast/i })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(pop))
    expect(cell(D.thu).getAttribute('aria-expanded')).toBe('true')
  })

  it('says "so far" for today and never uses the word missed', async () => {
    show(dataWith({ habits: [A, B], logs: doneLogs('a', TODAY) }))
    await userEvent.click(cell(TODAY))
    const pop = await screen.findByRole('dialog')
    expect(within(pop).getByText('1 of 2 done so far.')).toBeTruthy()
    await userEvent.click(cell('2026-11-20'))
    expect((await screen.findByRole('dialog')).textContent).not.toMatch(/miss|fail/i)
  })

  it('closes on Escape and returns focus to the tapped day', async () => {
    show()
    await userEvent.click(cell(D.tue))
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(cell(D.tue))
  })

  it('closes with its own 48px close button and focus returns to the day', async () => {
    show()
    await userEvent.click(cell(D.tue))
    const close = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close day details' })
    expect(close.className).toMatch(/size-12/)
    await userEvent.click(close)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(cell(D.tue))
  })

  it('closes on an outside tap and when the same day is tapped again', async () => {
    show()
    await userEvent.click(cell(D.tue))
    await screen.findByRole('dialog')
    fireEvent.pointerDown(document.body)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await userEvent.click(cell(D.tue))
    await screen.findByRole('dialog')
    await userEvent.click(cell(D.tue))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('switches to another day without stacking popovers', async () => {
    show()
    await userEvent.click(cell(D.tue))
    await screen.findByRole('dialog', { name: /Dec 1/ })
    await userEvent.click(cell(D.wed))
    expect(await screen.findByRole('dialog', { name: /Dec 2/ })).toBeTruthy()
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
  })

  it('moves between days with the arrow keys and opens with Enter', async () => {
    show()
    cell(TODAY).focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(cell('2026-11-27')) // same weekday, one week back
    await userEvent.keyboard('{ArrowRight}{ArrowUp}')
    expect(document.activeElement).toBe(cell(D.thu))
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(document.activeElement).toBe(cell(TODAY)) // Saturday is the future, so it stays on Friday
    expect(cell(TODAY).tabIndex).toBe(0)
    await userEvent.keyboard('{Home}')
    expect(document.activeElement).toBe(cell('2026-09-14'))
    await userEvent.keyboard('{End}{Enter}')
    expect(await screen.findByRole('dialog', { name: /Dec 4/ })).toBeTruthy()
  })

  it('keeps the page free of the popover until a day is chosen', () => {
    show()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Per-habit bars', () => {
  it('sorts by consistency and shows each habit with its counts', () => {
    show()
    const rows = screen.getAllByTestId('habit-bar')
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Read. 71 percent. 5 of 7 days. Open habit.',
      'Run. 33 percent. 2 of 6 days. Open habit.',
    ])
    expect(rows.every((r) => r.className.includes('min-h-12'))).toBe(true)
  })

  it('opens that habit when its bar is tapped', async () => {
    const { onOpenHabit } = show()
    await userEvent.click(screen.getByRole('button', { name: /^Run\./ }))
    expect(onOpenHabit).toHaveBeenCalledWith('b')
  })

  it('refills for a new range', async () => {
    show()
    await userEvent.click(screen.getByRole('tab', { name: 'Month' }))
    expect(await screen.findByRole('button', { name: /^Read\. 17 percent\. 5 of 30 days/ })).toBeTruthy()
    expect(screen.getByTestId('progress-bars').textContent).toMatch(/Last 30 days/)
  })

  it('says "still forming" for a new habit instead of a percentage', () => {
    show(dataWith({ habits: [habit({ id: 'n', name: 'Stretch', createdAt: D.thu })], logs: doneLogs('n', D.thu) }))
    const row = screen.getByRole('button', { name: /^Stretch\./ })
    expect(row.textContent).toMatch(/Still forming/)
    expect(row.getAttribute('aria-label')).toMatch(/Still forming\. 1 of 1 day\./)
  })

  it('counts weekly-target habits by the week', () => {
    const w = habit({ id: 'w', name: 'Gym', weeklyTarget: 2, createdAt: '2026-11-02' })
    show(dataWith({ habits: [w], logs: doneLogs('w', '2026-11-09', '2026-11-10', '2026-11-16', '2026-11-23', '2026-11-24') }))
    fireEvent.click(screen.getByRole('tab', { name: 'Month' }))
    expect(screen.getByRole('button', { name: /^Gym\. .* 2 of 3 weeks/ })).toBeTruthy()
  })

  it('marks archived habits and explains an empty list', () => {
    show(dataWith({ habits: [habit({ id: 'x', name: 'Old', createdAt: '2026-11-01', archivedAt: '2026-11-20' })], logs: doneLogs('x', '2026-11-05', '2026-11-06', '2026-11-07') }))
    fireEvent.click(screen.getByRole('tab', { name: 'All' }))
    expect(screen.getByRole('button', { name: /^Old\..*archived/ })).toBeTruthy()
    cleanup()
    show(dataWith({ habits: [habit({ createdAt: '2026-12-05' })] }))
    expect(screen.getByText(/appear here once they have days to score/)).toBeTruthy()
  })
})

describe('skeleton', () => {
  it('includes the heatmap grid and bar placeholders so nothing shifts', () => {
    const { container } = render(<ProgressSkeleton />)
    expect(container.querySelectorAll('.aspect-square')).toHaveLength(84)
  })
})
