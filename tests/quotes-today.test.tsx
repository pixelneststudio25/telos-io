// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { ToastProvider } from '../src/components/Toast'
import { addDays } from '../src/domain/dates'
import { fitting, resetQuoteMemoryForTests, QuoteSlot, resetTurnsForTests } from '../src/app/today/QuoteLine'
import { showIntentionOn } from '../src/lib/firstRun'
import { resetQuoteBankForTests } from '../src/lib/quoteBank'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import type { Data } from '../src/domain/types'
import { dataWith, habit } from './helpers'

let n = 0
async function store(data: Data) {
  const db = new TelosDB(`quotes-${n++}`)
  await replaceAll(db, data)
  return new Store(db, data)
}
const at = (iso: string, time = '09:00:00') => vi.setSystemTime(new Date(`${iso}T${time}`))
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); at('2026-12-06'); resetQuoteBankForTests(); resetQuoteMemoryForTests() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

const days = Array.from({ length: 6 }, (_, i) => addDays('2026-12-01', i))
const intentionDay = days.find((d) => showIntentionOn(d))!
const otherDay = days.find((d) => !showIntentionOn(d))!

async function mount(opts: { intention?: string; reward?: 'quiet' | 'balanced'; habits?: boolean } = {}) {
  const base = dataWith().settings
  const s = await store(dataWith({
    habits: opts.habits === false ? [] : [habit({ id: 'w', name: 'Water' })],
    settings: { ...base, onboarded: true, ...(opts.intention ? { intention: opts.intention } : {}), ...(opts.reward ? { reward: opts.reward } : {}) },
  }))
  return render(<ToastProvider><TodayScreen store={s} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
}
const text = () => screen.getByTestId('quote').querySelector('blockquote')!.textContent

describe('fitting quotes to one line', () => {
  const q = (id: string, length: number, faith = false) => ({ id, text: 'x'.repeat(length), author: null, source: null, kind: 'original' as const, confidence: 'high' as const, tone: [], moment: 'any' as const, faith })
  it('keeps everyday quotes to one line and lets verses take more', () => {
    const bank = [...Array.from({ length: 10 }, (_, i) => q(`s${i}`, 20)), q('long', 60), q('verse', 60, true)]
    const ids = fitting(bank, 40, (s) => s.length).map((x) => x.id)
    expect(ids).not.toContain('long')
    expect(ids).toContain('verse')
  })
})

describe('the quote on Today', () => {
  it('shows a quote, and another on the button or a swipe', async () => {
    at(otherDay)
    await mount()
    await screen.findByTestId('quote')
    const first = text()
    fireEvent.click(screen.getByRole('button', { name: 'Another quote' }))
    await waitFor(() => expect(text()).not.toBe(first))
    const second = text()
    const row = screen.getByTestId('quote-card')
    fireEvent(row, new MouseEvent('pointerdown', { bubbles: true, clientX: 200, clientY: 10 }))
    fireEvent(row, new MouseEvent('pointerup', { bubbles: true, clientX: 100, clientY: 12 }))
    await waitFor(() => expect(text()).not.toBe(second))
  })
  it('moves on when the ring finishes', async () => {
    at(otherDay)
    await mount()
    await screen.findByTestId('quote')
    const first = text()
    // jsdom only has the prefixed event, which is the one React listens for there.
    fireEvent(screen.getByTestId('quote-ring'), new Event('webkitAnimationEnd', { bubbles: true }))
    await waitFor(() => expect(text()).not.toBe(first))
  })
  it('does not swap while open, keeps it on a quick return, and changes it after hours away', async () => {
    at(otherDay, '07:00:00')
    await mount()
    await screen.findByTestId('quote')
    const first = text()
    at(otherDay, '11:30:00')
    expect(text()).toBe(first)
    cleanup()
    at(otherDay, '11:40:00')
    await mount()
    await screen.findByTestId('quote')
    const back = text()
    cleanup()
    at(otherDay, '11:50:00')
    await mount()
    await screen.findByTestId('quote')
    expect(text()).toBe(back)
    cleanup()
    at(otherDay, '16:00:00')
    await mount()
    await screen.findByTestId('quote')
    expect(text()).not.toBe(back)
  })
  it('shows a quote every day when there is no intention', async () => {
    at(intentionDay)
    await mount()
    expect(await screen.findByTestId('quote')).toBeTruthy()
  })
  it('does not show on an earlier day, and returns when you come back to today', async () => {
    at(otherDay)
    await mount()
    await screen.findByTestId('quote')
    fireEvent.click(screen.getByRole('button', { name: /^Previous day/ }))
    await screen.findByRole('button', { name: 'Back to today' })
    expect(screen.queryByTestId('quote')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to today' }))
    expect(await screen.findByTestId('quote')).toBeTruthy()
  })
  it('also shows on an empty Today, since it belongs to the header', async () => {
    at(otherDay)
    await mount({ habits: false })
    expect(await screen.findByTestId('quote')).toBeTruthy()
  })
  it('appears without any animation style in Quiet reward style', async () => {
    at(otherDay)
    await mount({ reward: 'quiet' })
    const fig = await screen.findByTestId('quote')
    expect(fig.getAttribute('style') ?? '').not.toMatch(/opacity:\s*0[;\s]/)
  })
})

describe('the intention in the rotation', () => {
  it('shows first where quotes stand still, then takes every fifth turn', async () => {
    resetTurnsForTests()
    render(<QuoteSlot still faith={false} intention="Be steadier" />)
    await screen.findByTestId('quote')
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Another quote' }))
    expect(screen.getByTestId('intention').textContent).toContain('Be steadier')
    next()
    expect(screen.queryByTestId('intention')).toBeNull()
    for (let i = 0; i < 3; i++) { next(); expect(screen.queryByTestId('intention')).toBeNull() }
    next()
    expect(screen.getByTestId('intention').textContent).toContain('Be steadier')
    next()
    expect(screen.queryByTestId('intention')).toBeNull()
  })
})
