// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { ToastProvider } from '../src/components/Toast'
import { addDays } from '../src/domain/dates'
import { attribution, dayPart, pickQuote, type Quote } from '../src/domain/quotes'
import { showIntentionOn } from '../src/lib/firstRun'
import { loadQuotes, resetQuoteBankForTests } from '../src/lib/quoteBank'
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
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); at('2026-12-06'); resetQuoteBankForTests() })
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
const expected = async (day: string, hour: string) => {
  const bank = await loadQuotes()
  return pickQuote(bank, day, dayPart(Number(hour.slice(0, 2)))) as Quote
}

describe('the quote on Today', () => {
  it('shows today’s quote, the one the date picks', async () => {
    at(otherDay)
    await mount()
    const fig = await screen.findByTestId('quote')
    const want = await expected(otherDay, '09:00')
    expect(fig.textContent).toContain(want.text)
  })
  it('credits the author of a classic and sets the words in quotation marks', async () => {
    // Find a day whose pick is a classic.
    const bank = await loadQuotes()
    const day = Array.from({ length: 60 }, (_, i) => addDays('2026-12-01', i)).find((d) => pickQuote(bank, d, 'morning')?.kind === 'classic' && !showIntentionOn(d))!
    at(day)
    await mount()
    const fig = await screen.findByTestId('quote')
    const q = pickQuote(bank, day, 'morning')!
    expect(fig.textContent).toContain(`“${q.text}”`)
    expect(fig.textContent).toContain(attribution(q)!)
  })
  it('shows a line written for Telos plainly, with no quotation marks and no credit', async () => {
    const bank = await loadQuotes()
    const day = Array.from({ length: 60 }, (_, i) => addDays('2026-12-01', i)).find((d) => pickQuote(bank, d, 'morning')?.kind === 'original' && !showIntentionOn(d))!
    at(day)
    await mount()
    const fig = await screen.findByTestId('quote')
    expect(fig.textContent).toBe(pickQuote(bank, day, 'morning')!.text)
    expect(fig.querySelector('figcaption')).toBeNull()
  })
  it('is the same at any time of the morning, and never swaps while the screen is open', async () => {
    at(otherDay, '07:00:00')
    await mount()
    const first = (await screen.findByTestId('quote')).textContent
    at(otherDay, '11:30:00')
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByTestId('quote').textContent).toBe(first)
  })
  it('shares the slot with the intention: the intention on its day, a quote on the others', async () => {
    at(intentionDay)
    await mount({ intention: 'Be steadier' })
    expect(screen.getByTestId('intention').textContent).toBe('Be steadier')
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByTestId('quote')).toBeNull()
    cleanup()
    at(otherDay)
    await mount({ intention: 'Be steadier' })
    expect(await screen.findByTestId('quote')).toBeTruthy()
    expect(screen.queryByTestId('intention')).toBeNull()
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
