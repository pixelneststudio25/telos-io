import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { parseBackup, serializeBackup } from '../src/state/backup'
import { evaluateChallenge } from '../src/domain/challenge'
import type { Data } from '../src/domain/types'
import { challenge, D, dataWith, doneLogs, habit, span } from './helpers'

let n = 0
async function make(d: Data) {
  const db = new TelosDB(`challenge-${n++}`)
  await replaceAll(db, d)
  return { db, store: new Store(db, d) }
}
const a = habit({ id: 'a', name: 'Read' })
const b = habit({ id: 'b', name: 'Run', order: 1 })
const ch = (p = {}) => challenge({ id: 'c1', name: 'Seven days', length: 7, habitIds: ['a', 'b'], startsAt: D.mon, ...p })
const chs = (s: Store) => s.getSnapshot().data.challenges
const persisted = async (db: TelosDB) => (await loadAll(db)).challenges

describe('store: createChallenge', () => {
  it('saves a trimmed challenge to memory and IndexedDB', async () => {
    const { db, store } = await make(dataWith({ habits: [a, b] }))
    const made = await store.createChallenge(ch({ name: '  Seven days  ', intention: '  Show up ', habitIds: ['a', 'b', 'a'] }), D.mon)
    expect(made).toEqual({ id: 'c1', name: 'Seven days', length: 7, habitIds: ['a', 'b'], startsAt: D.mon, intention: 'Show up' })
    expect(chs(store)).toEqual([made])
    expect(await persisted(db)).toEqual([made])
  })
  it('can start tomorrow, but not yesterday or later than tomorrow', async () => {
    const { store } = await make(dataWith({ habits: [a] }))
    await expect(store.createChallenge(ch({ habitIds: ['a'], startsAt: D.sun }), D.mon)).rejects.toThrow('today or tomorrow')
    await expect(store.createChallenge(ch({ habitIds: ['a'], startsAt: D.sat }), D.mon)).rejects.toThrow('today or tomorrow')
    await expect(store.createChallenge(ch({ habitIds: ['a'], startsAt: D.tue }), D.mon)).resolves.toMatchObject({ startsAt: D.tue })
  })
  it('rejects bad input and writes nothing', async () => {
    const weekly = habit({ id: 'w', weeklyTarget: 3, order: 2 })
    const old = habit({ id: 'old', order: 3, archivedAt: D.sun })
    const { db, store } = await make(dataWith({ habits: [a, b, weekly, old] }))
    await expect(store.createChallenge(ch({ name: '  ' }), D.mon)).rejects.toThrow('name')
    await expect(store.createChallenge(ch({ length: 10 as 7 }), D.mon)).rejects.toThrow('7, 30 or 66')
    await expect(store.createChallenge(ch({ habitIds: [] }), D.mon)).rejects.toThrow('at least one')
    await expect(store.createChallenge(ch({ habitIds: ['a', 'w'] }), D.mon)).rejects.toThrow('weekly target')
    await expect(store.createChallenge(ch({ habitIds: ['old'] }), D.mon)).rejects.toThrow('exist and are active')
    await expect(store.createChallenge(ch({ habitIds: ['ghost'] }), D.mon)).rejects.toThrow('exist and are active')
    expect(chs(store)).toEqual([])
    expect(await persisted(db)).toEqual([])
  })
  it('allows only one open challenge at a time, including one that starts tomorrow', async () => {
    const { store } = await make(dataWith({ habits: [a, b] }))
    await store.createChallenge(ch({ habitIds: ['a'], startsAt: D.tue }), D.mon)
    await expect(store.createChallenge(ch({ id: 'c2', habitIds: ['b'] }), D.mon)).rejects.toThrow('current challenge')
    await expect(store.createChallenge(ch({ habitIds: ['b'] }), D.mon)).rejects.toThrow('already exists')
    expect(chs(store)).toHaveLength(1)
  })
  it('lets the same habit join a new challenge once the old one has ended', async () => {
    const { store } = await make(dataWith({ habits: [a] }))
    await store.createChallenge(ch({ habitIds: ['a'] }), D.mon)
    await store.endChallenge('c1', 'stopped', D.mon)
    await expect(store.createChallenge(ch({ id: 'c2', habitIds: ['a'] }), D.mon)).resolves.toMatchObject({ id: 'c2' })
    expect(chs(store).map((c) => c.id)).toEqual(['c1', 'c2'])
  })
  it('settles an unreconciled ending before judging "one at a time"', async () => {
    const d = dataWith({ habits: [a], challenges: [ch({ habitIds: ['a'], startsAt: D.mon })] })
    const { store } = await make(d)
    // Monday was missed, so the first challenge is over even though nothing has recorded it yet.
    await expect(store.createChallenge(ch({ id: 'c2', habitIds: ['a'], startsAt: D.wed }), D.wed)).resolves.toMatchObject({ id: 'c2' })
    expect(chs(store).find((c) => c.id === 'c1')).toMatchObject({ endedAt: D.mon, endReason: 'missed' })
  })
})

describe('store: reconcileChallenges', () => {
  it('records the first miss as the end and persists it', async () => {
    const { db, store } = await make(dataWith({ habits: [a, b], logs: [...doneLogs('a', D.mon, D.tue), ...doneLogs('b', D.mon)], challenges: [ch()] }))
    expect(await store.reconcileChallenges(D.thu)).toBe(true)
    expect(chs(store)[0]).toMatchObject({ endedAt: D.tue, endReason: 'missed' })
    expect(await persisted(db)).toEqual(chs(store))
  })
  it('records completion on the final day', async () => {
    const logs = [...doneLogs('a', ...span(D.mon, D.sun)), ...doneLogs('b', ...span(D.mon, D.sun))]
    const { db, store } = await make(dataWith({ habits: [a, b], logs, challenges: [ch()] }))
    await store.reconcileChallenges('2026-12-10')
    expect(chs(store)[0]).toMatchObject({ completedAt: D.sun })
    expect(chs(store)[0].endedAt).toBeUndefined()
    expect((await persisted(db))[0].completedAt).toBe(D.sun)
  })
  it('is idempotent: a second run changes nothing and writes nothing', async () => {
    const { db, store } = await make(dataWith({ habits: [a, b], logs: doneLogs('a', D.mon), challenges: [ch()] }))
    expect(await store.reconcileChallenges(D.thu)).toBe(true)
    const first = chs(store), stored = await persisted(db)
    expect(await store.reconcileChallenges(D.thu)).toBe(false)
    expect(await store.reconcileChallenges('2026-12-20')).toBe(false)
    expect(chs(store)).toBe(first)
    expect(await persisted(db)).toEqual(stored)
  })
  it('leaves a running challenge alone', async () => {
    const { store } = await make(dataWith({ habits: [a, b], logs: [...doneLogs('a', D.mon), ...doneLogs('b', D.mon)], challenges: [ch()] }))
    expect(await store.reconcileChallenges(D.mon)).toBe(false)
    expect(await store.reconcileChallenges(D.tue)).toBe(false)
  })
  it('does not reopen an ended attempt when the missed day is backfilled', async () => {
    const { store } = await make(dataWith({ habits: [a, b], logs: doneLogs('a', D.mon), challenges: [ch()] }))
    await store.reconcileChallenges(D.wed)
    expect(chs(store)[0]).toMatchObject({ endedAt: D.mon })
    store.toggleDone(b, D.mon)
    expect(await store.reconcileChallenges(D.wed)).toBe(false)
    expect(chs(store)[0]).toMatchObject({ endedAt: D.mon, endReason: 'missed' })
  })
  it('holds through Pause and a Shield', async () => {
    const d = dataWith({ habits: [a], logs: doneLogs('a', D.mon, D.thu), shields: [{ habitId: 'a', date: D.wed }], challenges: [ch({ habitIds: ['a'] })], settings: { ...dataWith().settings, pause: { from: D.tue, to: D.tue } } })
    const { store } = await make(d)
    expect(await store.reconcileChallenges(D.fri)).toBe(false)
    expect(evaluateChallenge(chs(store)[0], store.getSnapshot().data, D.fri)).toEqual({ status: 'active' })
  })
})

describe('store: archiving a habit mid-challenge', () => {
  it('drops it from the set, keeps the challenge, and keeps history', async () => {
    const { db, store } = await make(dataWith({ habits: [a, b], logs: [...doneLogs('a', D.mon, D.tue), ...doneLogs('b', D.mon, D.tue)], challenges: [ch()] }))
    await store.archiveHabit('b', D.tue)
    expect(chs(store)).toHaveLength(1)
    expect(chs(store)[0]).toMatchObject({ habitIds: ['a'] })
    expect(chs(store)[0].endedAt).toBeUndefined()
    expect((await persisted(db))[0].habitIds).toEqual(['a'])
    // Every habit the challenge points at still exists.
    const ids = new Set(store.getSnapshot().data.habits.map((h) => h.id))
    expect(chs(store).every((c) => c.habitIds.every((id) => ids.has(id)))).toBe(true)
  })
  it('ends quietly when the last habit is archived, and keeps the challenge in history', async () => {
    const { store } = await make(dataWith({ habits: [a, b], logs: [...doneLogs('a', D.mon), ...doneLogs('b', D.mon)], challenges: [ch()] }))
    await store.archiveHabit('a', D.tue)
    await store.archiveHabit('b', D.tue)
    expect(chs(store)).toHaveLength(1)
    expect(chs(store)[0]).toMatchObject({ endedAt: D.tue, endReason: 'habits-removed' })
  })
  it('never deletes finished history when habits are archived', async () => {
    const done = ch({ id: 'old', startsAt: '2026-11-01', completedAt: '2026-11-07' })
    const { store } = await make(dataWith({ habits: [a, b], challenges: [done] }))
    await store.archiveHabit('a', D.mon)
    await store.archiveHabit('b', D.mon)
    expect(chs(store)).toEqual([done])
  })
})

describe('store: endChallenge, restartChallenge, closeout', () => {
  it('stops an open challenge and keeps it in history', async () => {
    const { db, store } = await make(dataWith({ habits: [a, b], challenges: [ch()] }))
    await store.endChallenge('c1', 'stopped', D.tue)
    expect(chs(store)[0]).toMatchObject({ endedAt: D.tue, endReason: 'stopped' })
    expect(await persisted(db)).toEqual(chs(store))
    await store.endChallenge('c1', 'missed', D.wed)
    expect(chs(store)[0]).toMatchObject({ endedAt: D.tue, endReason: 'stopped' })
  })
  it('restarts with the same set, name, length and intention, leaving the old attempt in history', async () => {
    const { store } = await make(dataWith({ habits: [a, b], logs: doneLogs('a', D.mon), challenges: [ch({ intention: 'Calm' })] }))
    const again = await store.restartChallenge('c1', D.wed, 'c-again')
    expect(again).toEqual({ id: 'c-again', name: 'Seven days', length: 7, habitIds: ['a', 'b'], startsAt: D.wed, intention: 'Calm' })
    expect(chs(store).map((c) => c.id)).toEqual(['c1', 'c-again'])
    expect(chs(store)[0]).toMatchObject({ endedAt: D.mon, endReason: 'missed' })
    expect(evaluateChallenge(again, store.getSnapshot().data, D.wed)).toEqual({ status: 'active' })
  })
  it('refuses to restart one that is still running', async () => {
    const { store } = await make(dataWith({ habits: [a, b], logs: [...doneLogs('a', D.mon), ...doneLogs('b', D.mon)], challenges: [ch()] }))
    await expect(store.restartChallenge('c1', D.mon)).rejects.toThrow('still running')
    await expect(store.restartChallenge('nope', D.mon)).rejects.toThrow('no longer exists')
  })
  it('drops habits that have left, and says so when none remain', async () => {
    const gone = habit({ id: 'b', order: 1, archivedAt: D.tue })
    const { store } = await make(dataWith({ habits: [a, gone], challenges: [ch({ endedAt: D.mon, endReason: 'missed' })] }))
    await expect(store.restartChallenge('c1', D.wed, 'c2')).resolves.toMatchObject({ habitIds: ['a'] })
    const none = await make(dataWith({ habits: [habit({ id: 'a', archivedAt: D.tue }), gone], challenges: [ch({ endedAt: D.mon, endReason: 'missed' })] }))
    await expect(none.store.restartChallenge('c1', D.wed)).rejects.toThrow('Choose new ones')
  })
  it('shows the close-out once', async () => {
    const { db, store } = await make(dataWith({ habits: [a, b], challenges: [ch({ completedAt: D.sun })] }))
    await store.acknowledgeChallengeCloseout('c1', '2026-12-07')
    expect(chs(store)[0].closeoutSeenAt).toBe('2026-12-07')
    await store.acknowledgeChallengeCloseout('c1', '2026-12-09')
    expect(chs(store)[0].closeoutSeenAt).toBe('2026-12-07')
    expect((await persisted(db))[0].closeoutSeenAt).toBe('2026-12-07')
    const ended = await make(dataWith({ habits: [a], challenges: [ch({ endedAt: D.mon, endReason: 'missed' })] }))
    await ended.store.acknowledgeChallengeCloseout('c1', D.wed)
    expect(chs(ended.store)[0].closeoutSeenAt).toBeUndefined()
  })
})

describe('challenges survive backup and restore', () => {
  it('round-trips through backup, replaceData and IndexedDB without loss', async () => {
    const { db, store } = await make(dataWith({ habits: [a, b], challenges: [ch({ completedAt: D.sun, closeoutSeenAt: D.sun, intention: 'Calm' }), ch({ id: 'c2', startsAt: '2026-12-08', length: 30 })] }))
    const exported = serializeBackup(store.getSnapshot().data)
    const restored = parseBackup(exported, D.mon)
    expect(restored.challenges).toEqual(chs(store))
    const other = await make(dataWith())
    await other.store.replaceData(restored)
    expect(chs(other.store)).toEqual(restored.challenges)
    expect(await persisted(other.db)).toEqual(restored.challenges)
    expect(await persisted(db)).toEqual(chs(store))
  })
  it('clearing all data clears challenges too', async () => {
    const { db, store } = await make(dataWith({ habits: [a], challenges: [ch({ habitIds: ['a'] })] }))
    await store.replaceData(dataWith())
    expect(chs(store)).toEqual([])
    expect(await persisted(db)).toEqual([])
  })
})
