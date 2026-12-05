// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProgressScreen } from '../src/app/progress/ProgressScreen'
import { honestCopy, heroSentence, liveSummary } from '../src/app/progress/copy'
import { rangeStats } from '../src/domain/progress'
import { ProgressSkeleton } from '../src/components/Skeleton'
import { D, dataWith, doneLogs, habit } from './helpers'

afterEach(cleanup)
const TODAY = D.fri

const show = (data = dataWith(), goTo = vi.fn()) => ({ goTo, ...render(<ProgressScreen goTo={goTo} data={data} today={TODAY} todayLabel="2 of 3 done today" />) })

describe('Progress shell', () => {
  it('shows the day-one empty state with no habits and sends you to Today', async () => {
    const { goTo } = show()
    expect(screen.getByText('Progress starts with day one')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Go to Today' }))
    expect(goTo).toHaveBeenCalledWith('today')
  })

  it('shows the honest first-week state instead of a percentage', () => {
    show(dataWith({ habits: [habit({ createdAt: D.wed })], logs: doneLogs('h1', D.wed, D.thu) }))
    const honest = screen.getByTestId('progress-honest')
    expect(within(honest).getByText('Your first week is still forming')).toBeTruthy()
    expect(within(honest).getByText(/2 of 3 days so far/)).toBeTruthy()
    expect(screen.queryByTestId('progress-rate')).toBeNull()
    expect(within(honest).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('67')
  })

  it('explains weekly-only data without inventing a daily percentage', () => {
    show(dataWith({ habits: [habit({ id: 'w', weeklyTarget: 2, createdAt: '2026-11-02' })] }))
    expect(screen.getByText('Weekly goals count by the week')).toBeTruthy()
    expect(screen.queryByRole('progressbar', { name: 'Days until your percentage appears' })).toBeNull()
  })

  it('shows the consistency number, its sentence and four tiles', () => {
    show(dataWith({ habits: [habit({ createdAt: D.mon })], logs: doneLogs('h1', D.mon, D.tue, D.thu) }))
    const hero = screen.getByTestId('progress-rate')
    expect(within(hero).getByText('75')).toBeTruthy() // screen reader text of the rolling digits
    expect(within(hero).getByText('A steady rhythm is forming.')).toBeTruthy()
    const tiles = screen.getAllByTestId('progress-tile')
    expect(tiles.map((t) => t.querySelector('p')?.textContent)).toEqual(['Best streak', 'Habits completed', 'Perfect days', 'Weekly goals'])
    expect(within(tiles[3]).getAllByText('—').length).toBeGreaterThan(0) // DigitRoll renders a screen-reader copy and a visual copy
    expect(within(tiles[3]).getByText('no full weeks yet')).toBeTruthy()
  })

  it('scores weekly goals in full weeks', () => {
    const wk = habit({ id: 'w', weeklyTarget: 2, createdAt: '2026-11-02' })
    show(dataWith({ habits: [habit({ createdAt: '2026-11-01' }), wk], logs: doneLogs('w', '2026-11-09', '2026-11-10', '2026-11-16', '2026-11-23', '2026-11-24') }))
    fireEvent.click(screen.getByRole('tab', { name: 'Month' }))
    const tile = screen.getAllByTestId('progress-tile')[3]
    expect(within(tile).getByText('2/3')).toBeTruthy()
    expect(within(tile).getByText('full weeks hit')).toBeTruthy()
  })

  it('shows the todayLabel in the header subline', () => {
    show(dataWith({ habits: [habit()] }))
    expect(screen.getByText('2 of 3 done today')).toBeTruthy()
  })
})

describe('Range control', () => {
  const data = () => dataWith({ habits: [habit({ createdAt: '2026-10-01' })], logs: doneLogs('h1', D.mon, D.tue, D.wed, D.thu, '2026-11-10', '2026-11-12') })

  it('is a labelled tablist of four 48px targets, with Week selected first', () => {
    show(data())
    const list = screen.getByRole('tablist', { name: 'Progress range' })
    const tabs = within(list).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Week', 'Month', '3 months', 'All'])
    expect(tabs.every((t) => t.className.includes('min-h-12'))).toBe(true)
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
  })

  it('changes the range, the label and the announcement', async () => {
    show(data())
    expect(screen.getByText('Consistency · Last 7 days')).toBeTruthy()
    await userEvent.click(screen.getByRole('tab', { name: 'Month' }))
    expect(screen.getByRole('tab', { name: 'Month' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Consistency · Last 30 days')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toMatch(/^Last 30 days\./)
  })

  it('moves with arrow keys, Home and End', async () => {
    show(data())
    const week = screen.getByRole('tab', { name: 'Week' })
    week.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Month' }).getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Month' }))
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'All' }).getAttribute('aria-selected')).toBe('true')
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Week' }).getAttribute('aria-selected')).toBe('true')
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'All' }).getAttribute('aria-selected')).toBe('true')
    await userEvent.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Week' }).getAttribute('aria-selected')).toBe('true')
  })
})

describe('copy and skeleton', () => {
  it('picks calm sentences for each band', () => {
    expect(heroSentence(95)).toMatch(/almost every day/)
    expect(heroSentence(75)).toMatch(/steady rhythm/)
    expect(heroSentence(50)).toMatch(/normal/)
    expect(heroSentence(10)).toMatch(/counts/)
  })

  it('never says a failure word', () => {
    const all = [95, 75, 50, 10].map(heroSentence).join(' ') + honestCopy(rangeStats(dataWith(), 'week', TODAY), false).body
    expect(all).not.toMatch(/fail|lazy|bad|behind|worst/i)
  })

  it('summarizes for screen readers', () => {
    const s = rangeStats(dataWith({ habits: [habit({ createdAt: D.mon })], logs: doneLogs('h1', D.mon, D.tue, D.thu) }), 'week', TODAY)
    expect(liveSummary(s, false)).toBe('Last 7 days. 75 percent consistency. 3 habits completed, 3 perfect days, best streak 1 day.')
  })

  it('has a skeleton that announces loading', () => {
    render(<ProgressSkeleton />)
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true')
  })
})
