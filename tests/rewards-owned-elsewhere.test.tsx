// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../src/components/Toast'
import { ChallengeCloseout } from '../src/app/challenges/ChallengeCloseout'
import { HabitsScreen } from '../src/app/habits/HabitsScreen'
import { emptyData, type Data } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store, useStore } from '../src/state/store'
import { challenge, dataWith, doneLogs, habit, span } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers() })

let n = 0
const marks = (badgesSeen: string[] = []) => ({ ...emptyData().settings, rewards: { badgesSeen, levelSeen: 0 } })
async function storeFor(d: Data) { const db = new TelosDB(`owned-${n++}`); await replaceAll(db, d); return new Store(db, d) }

describe('the challenge close-out owns the first-challenge badge', () => {
  const done = () => dataWith({ habits: [habit({ id: 'a', name: 'Read' })], challenges: [challenge({ id: 'c1', name: 'Seven days', length: 7, habitIds: ['a'], startsAt: '2026-11-01', completedAt: '2026-11-07' })] })
  function Harness({ store }: { store: Store }) { const { data } = useStore(store); return <ChallengeCloseout data={data} store={store} today="2026-12-10" /> }

  it('adds one line to the sheet while the badge is new, and marks it seen when the sheet is closed', async () => {
    const store = await storeFor({ ...done(), settings: marks() })
    render(<Harness store={store} />)
    expect((await screen.findByTestId('closeout-badge')).textContent).toBe('New badge: First challenge complete')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(store.getSnapshot().data.settings.rewards?.badgesSeen).toContain('first-challenge'))
  })
  it('leaves the line out once the badge has been seen, and for an account with no markers', async () => {
    const seen = await storeFor({ ...done(), settings: marks(['first-challenge']) })
    render(<Harness store={seen} />)
    await screen.findAllByText('Seven days')
    expect(screen.queryByTestId('closeout-badge')).toBeNull()
    cleanup()
    const none = await storeFor(done())
    render(<Harness store={none} />)
    await screen.findAllByText('Seven days')
    expect(screen.queryByTestId('closeout-badge')).toBeNull()
  })
  it('acknowledging marks it seen even when the sheet was never drawn (store level)', async () => {
    const store = await storeFor({ ...done(), settings: marks() })
    await store.acknowledgeChallengeCloseout('c1', '2026-12-10')
    expect(store.getSnapshot().data.settings.rewards?.badgesSeen).toEqual(['first-challenge'])
  })
})

describe('the streak milestone owns its streak badge', () => {
  it('marks streak-7 as seen when the 7-day celebration shows, and tells the shell while it is up', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T09:00:00'))
    const data = { ...dataWith({ habits: [habit({ id: 'read', name: 'Read' })], logs: doneLogs('read', ...span('2026-11-28', '2026-12-03')) }), settings: { ...marks(), reward: 'balanced' as const } }
    const store = await storeFor(data)
    const onCelebrating = vi.fn()
    render(<ToastProvider><HabitsScreen store={store} onCreate={vi.fn()} onEdit={vi.fn()} onCreateTemporary={vi.fn()} onCelebrating={onCelebrating} /></ToastProvider>)
    fireEvent.click(screen.getByText('Read').closest('button')!)
    fireEvent.click(await screen.findByRole('button', { name: 'Mark today done' }))
    expect(await screen.findByTestId('celebration')).toBeTruthy()
    expect(store.getSnapshot().data.settings.rewards?.badgesSeen).toContain('streak-7')
    expect(onCelebrating).toHaveBeenCalledWith(true)
    fireEvent.click(screen.getByTestId('celebration'))
    await waitFor(() => expect(onCelebrating).toHaveBeenLastCalledWith(false))
  })
})
