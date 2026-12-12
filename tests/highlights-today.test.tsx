// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { ToastProvider } from '../src/components/Toast'
import { useCarouselAutoplay } from '../src/hooks/useCarouselAutoplay'
import { CAROUSEL_KEY, autoplayedOn, markAutoplayed } from '../src/lib/carouselMemory'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import type { Data } from '../src/domain/types'
import { dataWith, doneLogs, habit, span, storageSpyTarget } from './helpers'

let n = 0
async function store(data: Data) {
  const db = new TelosDB(`highlights-${n++}`)
  await replaceAll(db, data)
  return new Store(db, data)
}
// Monday 2026-12-07, morning. Last week ran Monday 11-30 to Sunday 12-06.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-07T09:00:00')); localStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

const a = habit({ id: 'a', name: 'Water' })
const b = habit({ id: 'b', name: 'Walk', order: 1 })
const lastWeek = span('2026-11-30', '2026-12-06')

async function mount(data: Data, goTo = vi.fn()) {
  const s = await store({ ...data, settings: { ...data.settings, onboarded: true } })
  render(<ToastProvider><TodayScreen store={s} goTo={goTo} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
  return goTo
}
// Water every day last week and today; Walk never. So: yesterday 1 of 2, a recap with a nudge, and no perfect day yet.
const busy = () => dataWith({ habits: [a, b], logs: doneLogs('a', ...lastWeek, '2026-12-07') })

describe('extra cards on Today', () => {
  it('shows Yesterday and the week recap as cards, the recap first on the first day of the week', async () => {
    await mount(busy())
    const y = await screen.findByTestId('yesterday-card')
    const r = await screen.findByTestId('recap-card')
    expect(y.textContent).toContain('1')
    expect(y.textContent).toContain('of 2')
    expect(r.textContent).toContain('Walk could use a nudge')
    expect(r.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('shows the next badge once part of today is done, a moment after the tap settles', async () => {
    await mount(busy())
    expect(screen.queryByTestId('badge-card')).toBeNull()
    const card = await screen.findByTestId('badge-card', undefined, { timeout: 2500 })
    expect(card.getAttribute('data-badge')).toBe('first-perfect-day')
    expect(card.textContent).toContain('One more habit today.')
  })
  it('opens a sheet from Yesterday that lists what was done and what was not', async () => {
    await mount(busy())
    fireEvent.click(await screen.findByTestId('yesterday-card'))
    const done = await screen.findByTestId('yesterday-done')
    const notDone = await screen.findByTestId('yesterday-notdone')
    expect(within(done).getByText('Water')).toBeTruthy()
    expect(within(notDone).getByText('Walk')).toBeTruthy()
  })
  it('"Open yesterday" goes to that day', async () => {
    await mount(busy())
    fireEvent.click(await screen.findByTestId('yesterday-card'))
    fireEvent.click(await screen.findByRole('button', { name: 'Open yesterday' }))
    expect(await screen.findByRole('button', { name: /back to today/i })).toBeTruthy()
  })
  it('opens last week’s habits from the recap, and "Open Progress" goes to Progress', async () => {
    const goTo = await mount(busy())
    fireEvent.click(await screen.findByTestId('recap-card'))
    const list = await screen.findByTestId('recap-habits')
    expect(within(list).getByText('7 of 7 days')).toBeTruthy()
    expect(within(list).getByText('0 of 7 days')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open Progress' }))
    expect(goTo).toHaveBeenCalledWith('progress')
  })
  it('adds nothing for a brand-new account, and nothing on a past day', async () => {
    await mount(dataWith({ habits: [habit({ id: 'n', name: 'New', createdAt: '2026-12-07' })] }))
    await new Promise((r) => setTimeout(r, 600))
    for (const id of ['yesterday-card', 'recap-card', 'badge-card']) expect(screen.queryByTestId(id)).toBeNull()
    cleanup()
    await mount(busy())
    await screen.findByTestId('yesterday-card')
    fireEvent.click(screen.getByRole('button', { name: /previous day/i }))
    await waitFor(() => expect(screen.queryByTestId('yesterday-card')).toBeNull())
    expect(screen.queryByTestId('recap-card')).toBeNull()
  })
  it('keeps every card inside the five-card cap', async () => {
    await mount(busy())
    await screen.findByTestId('badge-card', undefined, { timeout: 2500 })
    const strip = screen.getByRole('region', { name: 'Today at a glance' })
    expect(strip.children.length).toBeLessThanOrEqual(5)
  })
})

describe('carousel memory', () => {
  it('remembers the day it played, and survives storage that throws', () => {
    expect(autoplayedOn()).toBeNull()
    markAutoplayed('2026-12-07')
    expect(localStorage.getItem(CAROUSEL_KEY)).toBe('2026-12-07')
    expect(autoplayedOn()).toBe('2026-12-07')
    vi.spyOn(storageSpyTarget(), 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(storageSpyTarget(), 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(autoplayedOn()).toBeNull()
    expect(() => markAutoplayed('2026-12-08')).not.toThrow()
  })
})

describe('carousel autoplay options', () => {
  const START = 2400, CARD = 6300
  const strip = () => { const el = document.createElement('div'); el.scrollTo = vi.fn() as never; return { current: el } }
  const run = (count: number, opts: Parameters<typeof useCarouselAutoplay>[3], reduced: boolean | null = false) => {
    vi.useRealTimers() // the file-level setup only fakes Date; these need every timer faked
    vi.useFakeTimers()
    return renderHook((p: { count: number }) => useCarouselAutoplay(strip(), p.count, reduced, opts), { initialProps: { count } })
  }

  it('tours only the first three cards, then stops', () => {
    const onStart = vi.fn()
    const { result } = run(5, { max: 3, onStart })
    const seen: number[] = []
    for (let i = 0; i < 4; i++) { act(() => { vi.advanceTimersByTime(i === 0 ? START + CARD : CARD) }); seen.push(result.current.active) }
    expect(seen.every((i) => i <= 2)).toBe(true)
    expect(result.current.active).toBe(0)
    expect(result.current.held).toBe(true)
    expect(onStart).toHaveBeenCalledTimes(1)
  })
  it('does not play at all when it is not allowed, such as once it has played today or in Quiet reward style', () => {
    const onStart = vi.fn()
    const { result } = run(4, { max: 3, allowed: false, onStart })
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(onStart).not.toHaveBeenCalled()
    expect(result.current.active).toBe(0)
    expect(result.current.held).toBe(true)
  })
  it('does not play under reduced motion', () => {
    const onStart = vi.fn()
    run(4, { max: 3, onStart }, true)
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(onStart).not.toHaveBeenCalled()
  })
  it('still plays if the other cards arrive a moment after the first render', () => {
    const onStart = vi.fn()
    const { rerender } = run(1, { max: 3, onStart })
    act(() => { vi.advanceTimersByTime(300) })
    rerender({ count: 3 })
    act(() => { vi.advanceTimersByTime(START + 100) })
    expect(onStart).toHaveBeenCalledTimes(1)
  })
})
