// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProgressScreen } from '../src/app/progress/ProgressScreen'
import { ChallengeCloseout } from '../src/app/challenges/ChallengeCloseout'
import { TodayChallengeCard, todayChallenge } from '../src/app/challenges/TodayChallengeCard'
import { endedCopy, missedNote } from '../src/app/challenges/copy'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store, useStore } from '../src/state/store'
import type { Data } from '../src/domain/types'
import { challenge, D, dataWith, doneLogs, habit, span } from './helpers'

afterEach(cleanup)

let seq = 0
async function mount(d: Data, today: string, opts: { reconcile?: boolean } = {}) {
  const db = new TelosDB(`challenges-ui-${seq++}`)
  await replaceAll(db, d)
  const store = new Store(db, d)
  if (opts.reconcile) await store.reconcileChallenges(today)
  return { db, store }
}

function Harness({ store, today, open }: { store: Store; today: string; open?: string }) {
  const { data } = useStore(store)
  return <ProgressScreen goTo={() => {}} data={data} today={today} store={store} openChallengeId={open} />
}
function CloseoutHarness({ store, today }: { store: Store; today: string }) {
  const { data } = useStore(store)
  return <ChallengeCloseout data={data} store={store} today={today} />
}

const read = habit({ id: 'a', name: 'Read' })
const run = habit({ id: 'b', name: 'Run', order: 1 })
const stretch = habit({ id: 'w', name: 'Stretch', order: 2, weeklyTarget: 3 })
const seven = (p = {}) => challenge({ id: 'c1', name: 'Seven days', length: 7, habitIds: ['a'], startsAt: D.mon, ...p })

describe('Start a challenge', () => {
  it('creates a challenge from the sheet and opens its detail', async () => {
    const { store } = await mount(dataWith({ habits: [read, run, stretch] }), D.mon)
    render(<Harness store={store} today={D.mon} />)
    await userEvent.click(screen.getByRole('button', { name: 'Start a challenge' }))
    const dialog = await screen.findByRole('dialog', { name: 'Start a challenge' })
    // A weekly-target habit is shown but cannot be chosen, with a reason.
    expect((within(dialog).getByRole('checkbox', { name: 'Stretch' }) as HTMLInputElement).disabled).toBe(true)
    expect(within(dialog).getByText(/Weekly goals can’t join a challenge/)).toBeTruthy()
    // Start is off until a habit is picked.
    expect((within(dialog).getByRole('button', { name: 'Start challenge' }) as HTMLButtonElement).disabled).toBe(true)
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Read' }))
    await userEvent.click(within(dialog).getByRole('radio', { name: /^7 days/ }))
    expect((within(dialog).getByLabelText('Name') as HTMLInputElement).value).toBe('7-day challenge')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start challenge' }))
    expect(await screen.findByText('Day 1 of 7')).toBeTruthy()
    const made = store.getSnapshot().data.challenges
    expect(made).toHaveLength(1)
    expect(made[0]).toMatchObject({ name: '7-day challenge', length: 7, habitIds: ['a'], startsAt: D.mon })
  })

  it('can start tomorrow', async () => {
    const { store } = await mount(dataWith({ habits: [read] }), D.mon)
    render(<Harness store={store} today={D.mon} />)
    await userEvent.click(screen.getByRole('button', { name: 'Start a challenge' }))
    const dialog = await screen.findByRole('dialog', { name: 'Start a challenge' })
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Read' }))
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Tomorrow' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start challenge' }))
    expect(await screen.findByText('Starts tomorrow')).toBeTruthy()
    expect(store.getSnapshot().data.challenges[0].startsAt).toBe(D.tue)
  })

  it('disables Start with a reason when only weekly-target habits exist', async () => {
    const { store } = await mount(dataWith({ habits: [stretch] }), D.mon)
    render(<Harness store={store} today={D.mon} />)
    expect((screen.getByRole('button', { name: 'Start a challenge' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Add a daily habit first/)).toBeTruthy()
  })
})

describe('A missed day', () => {
  it('ends the attempt gently and Start again pre-fills the same set', async () => {
    const { store } = await mount(dataWith({ habits: [read, run], challenges: [seven({ habitIds: ['a', 'b'] })] }), D.wed, { reconcile: true })
    expect(store.getSnapshot().data.challenges[0]).toMatchObject({ endedAt: D.mon, endReason: 'missed' })
    render(<Harness store={store} today={D.wed} />)
    const note = screen.getByTestId('challenge-ended-note')
    expect(within(note).getByText(missedNote)).toBeTruthy()
    expect(within(screen.getByTestId('challenge-section')).queryByText(/missed|failed/i)).toBeNull()
    await userEvent.click(within(note).getByRole('button', { name: 'Start again' }))
    const dialog = await screen.findByRole('dialog', { name: 'Start a challenge' })
    expect((within(dialog).getByRole('checkbox', { name: 'Read' }) as HTMLInputElement).checked).toBe(true)
    expect((within(dialog).getByRole('checkbox', { name: 'Run' }) as HTMLInputElement).checked).toBe(true)
    expect((within(dialog).getByLabelText('Name') as HTMLInputElement).value).toBe('Seven days')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start challenge' }))
    expect(await screen.findByText('Day 1 of 7')).toBeTruthy()
    const all = store.getSnapshot().data.challenges
    expect(all).toHaveLength(2)
    expect(all.filter((c) => !c.endedAt && !c.completedAt)).toHaveLength(1)
    expect(all.find((c) => c.id === 'c1')).toMatchObject({ endReason: 'missed' })
  })

  it('shows the ended attempt in its detail with calm wording and Start again', async () => {
    const { store } = await mount(dataWith({ habits: [read], challenges: [seven()] }), D.wed, { reconcile: true })
    render(<Harness store={store} today={D.wed} open="c1" />)
    expect(await screen.findByText(missedNote)).toBeTruthy()
    expect(screen.getByTestId('challenge-hero').getAttribute('data-tone')).toBe('quiet')
    expect(screen.getByRole('button', { name: 'Start again' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Stop challenge' })).toBeNull()
  })
})

describe('Challenge detail', () => {
  it('shows the day, the habits and lets you stop with a confirmation', async () => {
    const { store } = await mount(dataWith({ habits: [read], logs: doneLogs('a', D.mon), challenges: [seven()] }), D.tue)
    render(<Harness store={store} today={D.tue} />)
    await userEvent.click(screen.getByTestId('challenge-card'))
    expect(await screen.findByText('Day 2 of 7')).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Challenge progress' }).getAttribute('aria-valuenow')).toBe('1')
    expect(screen.getByText('Due today')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Stop challenge' }))
    const confirm = await screen.findByRole('dialog', { name: 'Stop this challenge?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Stop challenge' }))
    expect(await screen.findByText(endedCopy('stopped'))).toBeTruthy()
    expect(store.getSnapshot().data.challenges[0]).toMatchObject({ endedAt: D.tue, endReason: 'stopped' })
  })

  it('keeps going when you choose Keep going', async () => {
    const { store } = await mount(dataWith({ habits: [read], challenges: [seven()] }), D.mon)
    render(<Harness store={store} today={D.mon} open="c1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Stop challenge' }))
    const confirm = await screen.findByRole('dialog', { name: 'Stop this challenge?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Keep going' }))
    expect(store.getSnapshot().data.challenges[0].endedAt).toBeUndefined()
  })

  it('goes back to the Progress list', async () => {
    const { store } = await mount(dataWith({ habits: [read], challenges: [seven()] }), D.mon)
    render(<Harness store={store} today={D.mon} open="c1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Back' }))
    expect(await screen.findByTestId('challenge-card')).toBeTruthy()
  })
})

describe('Completion', () => {
  const week = () => dataWith({ habits: [read], logs: doneLogs('a', ...span(D.mon, D.sun)), challenges: [seven()] })

  it('turns the detail gold once the full length is reached', async () => {
    const { store } = await mount(week(), D.sun, { reconcile: true })
    expect(store.getSnapshot().data.challenges[0].completedAt).toBe(D.sun)
    render(<Harness store={store} today={D.sun} open="c1" />)
    expect(await screen.findByText('7 of 7 days')).toBeTruthy()
    expect(screen.getByTestId('challenge-hero').getAttribute('data-tone')).toBe('gold')
    expect(screen.getAllByText('Challenge complete').length).toBeGreaterThan(0)
  })

  it('shows the close-out sheet once, then records that it was seen', async () => {
    const { store } = await mount(week(), D.sun, { reconcile: true })
    render(<CloseoutHarness store={store} today={D.sun} />)
    const dialog = await screen.findByRole('dialog', { name: 'Challenge complete' })
    expect(within(dialog).getByText('Seven days')).toBeTruthy()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(store.getSnapshot().data.challenges[0].closeoutSeenAt).toBe(D.sun))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('does not show the close-out again once seen', async () => {
    const d = week(); d.challenges = [seven({ completedAt: D.sun, closeoutSeenAt: D.sun })]
    const { store } = await mount(d, D.sun)
    render(<CloseoutHarness store={store} today={D.sun} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Today card', () => {
  it('shows the day count and opens the challenge', async () => {
    const d = dataWith({ habits: [read], challenges: [seven()] })
    const onOpen = vi.fn()
    render(<TodayChallengeCard challenge={d.challenges[0]} data={d} today={D.mon} onOpen={onOpen} />)
    expect(screen.getByText('Day 1 of 7')).toBeTruthy()
    await userEvent.click(screen.getByTestId('challenge-today-card'))
    expect(onOpen).toHaveBeenCalledWith('c1')
  })

  it('only offers a challenge that is still running or about to start', () => {
    const running = dataWith({ habits: [read], challenges: [seven()] })
    expect(todayChallenge(running, D.mon)?.id).toBe('c1')
    expect(todayChallenge(dataWith({ habits: [read], challenges: [seven({ startsAt: D.tue })] }), D.mon)?.id).toBe('c1')
    // Past a miss the data says it ended, even before the store has recorded it.
    expect(todayChallenge(running, D.wed)).toBeUndefined()
    expect(todayChallenge(dataWith({ habits: [read], challenges: [seven({ completedAt: D.sun })] }), D.sun)).toBeUndefined()
    expect(todayChallenge(dataWith({ habits: [read] }), D.mon)).toBeUndefined()
  })
})

describe('Challenge history', () => {
  it('lists finished attempts newest first and opens one', async () => {
    const old = challenge({ id: 'c2', name: 'Old sprint', length: 7, habitIds: ['a'], startsAt: '2026-11-09', completedAt: '2026-11-15' })
    const d = dataWith({ habits: [read], logs: doneLogs('a', ...span('2026-11-09', '2026-11-15')), challenges: [old, seven({ endedAt: D.tue, endReason: 'missed' })] })
    const { store } = await mount(d, D.wed)
    render(<Harness store={store} today={D.wed} />)
    await userEvent.click(screen.getByRole('button', { name: 'Challenge history' }))
    expect(await screen.findByText('2 finished')).toBeTruthy()
    const rows = screen.getAllByRole('button').filter((b) => /Seven days|Old sprint/.test(b.textContent ?? ''))
    expect(rows.map((r) => (/Seven days/.test(r.textContent ?? '') ? 'Seven days' : 'Old sprint'))).toEqual(['Seven days', 'Old sprint'])
    expect(screen.getByText('Completed')).toBeTruthy()
    await userEvent.click(rows[1])
    expect(await screen.findByText('7 of 7 days')).toBeTruthy()
  })
})
