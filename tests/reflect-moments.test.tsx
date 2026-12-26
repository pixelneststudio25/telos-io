// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChallengeCloseout } from '../src/app/challenges/ChallengeCloseout'
import { SeasonDetail } from '../src/app/habits/SeasonDetail'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { useReflect } from '../src/app/reflect/useReflect'
import { ToastProvider } from '../src/components/Toast'
import { CHALLENGE_PROMPT_ID } from '../src/domain/reflectMoments'
import { challengePrompt, promptById, seasonPrompt, weekPrompt } from '../src/domain/reflectPrompts'
import type { Data, Reflection } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store, useStore } from '../src/state/store'
import { challenge, dataWith, doneLogs, habit, season, span } from './helpers'

// Monday 2026-12-07 morning. Last week ran Monday 11-30 to Sunday 12-06.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-07T09:00:00')); localStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

let n = 0
const make = async (data: Data) => {
  const db = new TelosDB(`moments-${n++}`)
  const d = { ...data, settings: { ...data.settings, onboarded: true } }
  await replaceAll(db, d)
  return new Store(db, d)
}
const mem = (s: Store) => s.getSnapshot().data.reflections
const live = (s: Store) => mem(s).filter((r) => !r.deletedAt)
const WEEK_FROM = '2026-11-30', WEEK_TO = '2026-12-06'
const a = habit({ id: 'a', name: 'Water' })
const b = habit({ id: 'b', name: 'Walk', order: 1 })
const busy = () => dataWith({ habits: [a, b], logs: doneLogs('a', ...span(WEEK_FROM, WEEK_TO), '2026-12-07') })
const write = (words: string) => { fireEvent.change(screen.getByRole('textbox'), { target: { value: words } }); fireEvent.click(screen.getByRole('button', { name: 'Save' })) }

describe('Reflect on the Week recap', () => {
  const open = async (data = busy()) => {
    const s = await make(data)
    render(<ToastProvider><TodayScreen store={s} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} /></ToastProvider>)
    fireEvent.click(await screen.findByTestId('recap-card'))
    await screen.findByTestId('recap-habits')
    return s
  }
  it('offers the button under the recap, and opening the recap alone saves nothing', async () => {
    const s = await open()
    expect(screen.getByRole('button', { name: 'Reflect on your week' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open Progress' }))
    expect(mem(s)).toEqual([])
    expect(screen.queryByRole('dialog', { name: weekPrompt(WEEK_FROM).title })).toBeNull()
  })
  it('closes the recap and asks this week’s prompt, then saves it against the last day of that week', async () => {
    const s = await open()
    fireEvent.click(screen.getByRole('button', { name: 'Reflect on your week' }))
    const title = weekPrompt(WEEK_FROM).title
    expect(await screen.findByRole('dialog', { name: title })).toBeTruthy()
    expect(screen.queryByTestId('recap-habits')).toBeNull()
    write('The early start worked.')
    await waitFor(() => expect(live(s)).toHaveLength(1))
    expect(live(s)[0]).toMatchObject({ date: WEEK_TO, promptId: weekPrompt(WEEK_FROM).id, text: 'The early start worked.' })
    expect(promptById(live(s)[0].promptId)?.moment).toBe('week')
  })
  it('once answered the button says Edit, and saving again changes the same entry', async () => {
    const existing: Reflection = { id: 'w1', date: WEEK_TO, promptId: weekPrompt(WEEK_FROM).id, chips: [], text: 'First thoughts.', createdAt: '2026-12-06T20:00:00.000Z', updatedAt: '2026-12-06T20:00:00.000Z' }
    const s = await open({ ...busy(), reflections: [existing] })
    expect(screen.queryByRole('button', { name: 'Reflect on your week' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Edit your reflection' }))
    expect((await screen.findByRole('textbox') as HTMLTextAreaElement).value).toBe('First thoughts.')
    write('Better thoughts.')
    await waitFor(() => expect(live(s)[0].text).toBe('Better thoughts.'))
    expect(mem(s)).toHaveLength(1)
  })
})

function ChallengeHarness({ store }: { store: Store }) {
  const { data } = useStore(store)
  const reflect = useReflect(store, data.reflections)
  return <><ChallengeCloseout data={data} store={store} today="2026-12-07" onReflect={(c) => reflect.ask(c.completedAt!, CHALLENGE_PROMPT_ID)} />{reflect.sheet}</>
}
const done = challenge({ id: 'c1', name: 'Seven days', length: 7, habitIds: ['a'], startsAt: WEEK_FROM, completedAt: WEEK_TO })

describe('Reflect on the challenge close-out', () => {
  it('the button records the close-out as seen, then asks the challenge prompt against the day it was completed', async () => {
    const s = await make(dataWith({ habits: [a], challenges: [done] }))
    render(<ChallengeHarness store={s} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reflect on this challenge' }))
    expect(await screen.findByRole('dialog', { name: challengePrompt.title })).toBeTruthy()
    await waitFor(() => expect(s.getSnapshot().data.challenges[0].closeoutSeenAt).toBe('2026-12-07'))
    // The close-out stays in the page until its exit animation ends, which takes longer on a slow build machine.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Challenge complete' })).toBeNull(), { timeout: 3000 })
    write('Smaller steps work.')
    await waitFor(() => expect(live(s)).toHaveLength(1))
    expect(live(s)[0]).toMatchObject({ date: WEEK_TO, promptId: 'challenge-learned' })
  })
  it('Done changes nothing from before: no reflection, no second sheet', async () => {
    const s = await make(dataWith({ habits: [a], challenges: [done] }))
    render(<ChallengeHarness store={s} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }))
    await waitFor(() => expect(s.getSnapshot().data.challenges[0].closeoutSeenAt).toBe('2026-12-07'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mem(s)).toEqual([])
  })
  it('a challenge that was already answered offers Edit, not a second answer', async () => {
    const mine: Reflection = { id: 'c-ans', date: WEEK_TO, promptId: 'challenge-learned', chips: [], text: 'Already said.', createdAt: 'a', updatedAt: 'a' }
    const s = await make({ ...dataWith({ habits: [a], challenges: [done] }), reflections: [mine] })
    render(<ChallengeHarness store={s} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit your reflection' }))
    expect((await screen.findByRole('textbox') as HTMLTextAreaElement).value).toBe('Already said.')
    write('Changed.')
    await waitFor(() => expect(live(s)[0].text).toBe('Changed.'))
    expect(mem(s)).toHaveLength(1)
  })
})

function SeasonHarness({ store }: { store: Store }) {
  const { data } = useStore(store)
  return <SeasonDetail season={data.seasons[0]} data={data} store={store} onBack={() => {}} onEdit={() => {}} onCreateTemporary={() => {}} onToast={() => {}} />
}
const past = season({ id: 's1', name: 'Autumn', startsAt: '2026-10-01', endsAt: '2026-12-01' })

describe('Reflect on the Season close-out', () => {
  it('the button records the close-out as seen, then asks the Season prompt against the Season’s last day', async () => {
    const s = await make(dataWith({ habits: [a], seasons: [past] }))
    render(<SeasonHarness store={s} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reflect on this Season' }))
    expect(await screen.findByRole('dialog', { name: seasonPrompt.title })).toBeTruthy()
    await waitFor(() => expect(s.getSnapshot().data.seasons[0].closeoutSeenAt).toBe('2026-12-07'))
    write('My best routine.')
    await waitFor(() => expect(live(s)).toHaveLength(1))
    expect(live(s)[0]).toMatchObject({ date: '2026-12-01', promptId: 'season-carry' })
  })
  it('Review my Season changes nothing from before: no reflection, no second sheet', async () => {
    const s = await make(dataWith({ habits: [a], seasons: [past] }))
    render(<SeasonHarness store={s} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Review my Season' }))
    await waitFor(() => expect(s.getSnapshot().data.seasons[0].closeoutSeenAt).toBe('2026-12-07'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mem(s)).toEqual([])
  })
  it('does not open the reflection when the close-out could not be saved', async () => {
    const s = await make(dataWith({ habits: [a], seasons: [past] }))
    vi.spyOn(s, 'acknowledgeSeasonCloseout').mockRejectedValue(new Error('disk'))
    render(<SeasonHarness store={s} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reflect on this Season' }))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('dialog', { name: seasonPrompt.title })).toBeNull()
    expect(within(screen.getByRole('dialog', { name: 'Your Season is complete' })).getByRole('button', { name: 'Review my Season' })).toBeTruthy()
  })
  it('an answered Season offers Edit', async () => {
    const mine: Reflection = { id: 's-ans', date: '2026-12-01', promptId: 'season-carry', chips: [], text: 'Kept.', createdAt: 'a', updatedAt: 'a' }
    const s = await make({ ...dataWith({ habits: [a], seasons: [past] }), reflections: [mine] })
    render(<SeasonHarness store={s} />)
    expect(await screen.findByRole('button', { name: 'Edit your reflection' })).toBeTruthy()
  })
})
