import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import type { Data } from '../src/domain/types'
import { challenge, D, dataWith, doneLogs, habit, season } from './helpers'

let n = 0
async function make(d: Data) {
  const db = new TelosDB(`bulk-${n++}`)
  await replaceAll(db, d)
  return { db, store: new Store(db, d) }
}
const mk = (id: string, order: number, p = {}) => habit({ id, name: id.toUpperCase(), order, ...p })
const four = () => [mk('a', 0), mk('b', 1), mk('c', 2), mk('d', 3)]
const habits = (s: Store) => s.getSnapshot().data.habits
const active = (s: Store) => habits(s).filter((h) => !h.archivedAt).sort((x, y) => x.order - y.order)
const ids = (hs: { id: string }[]) => hs.map((h) => h.id)

describe('bulk archive', () => {
  it('archives several habits in one commit and closes up the order of the rest', async () => {
    const { db, store } = await make(dataWith({ habits: four() }))
    let commits = 0
    store.subscribe(() => { commits++ })
    const r = await store.archiveHabits(['b', 'c'], D.tue)
    expect(r.changed).toEqual(['b', 'c'])
    expect(r.skipped).toEqual([])
    expect(commits).toBe(1)
    expect(active(store).map((h) => [h.id, h.order])).toEqual([['a', 0], ['d', 1]])
    expect(habits(store).filter((h) => h.archivedAt).map((h) => [h.id, h.archivedAt])).toEqual(expect.arrayContaining([['b', D.tue], ['c', D.tue]]))
    const saved = (await loadAll(db)).habits
    expect(saved.filter((h) => h.archivedAt).map((h) => h.id).sort()).toEqual(['b', 'c'])
    expect(saved.filter((h) => !h.archivedAt).sort((x, y) => x.order - y.order).map((h) => [h.id, h.order])).toEqual([['a', 0], ['d', 1]])
  })

  it('says which habits it left alone, and why, and handles repeated ids', async () => {
    const { store } = await make(dataWith({ habits: [...four().slice(0, 3), mk('d', 3, { archivedAt: D.mon })] }))
    const r = await store.archiveHabits(['a', 'a', 'd', 'zzz'], D.tue)
    expect(r.changed).toEqual(['a'])
    expect(r.skipped).toEqual([{ id: 'd', reason: 'already' }, { id: 'zzz', reason: 'missing' }])
    expect(active(store).map((h) => h.id)).toEqual(['b', 'c'])
  })

  it('changes nothing when nothing qualifies', async () => {
    const { store } = await make(dataWith({ habits: four() }))
    let commits = 0
    store.subscribe(() => { commits++ })
    const r = await store.archiveHabits(['nope'], D.tue)
    expect(r.changed).toEqual([])
    expect(commits).toBe(0)
    await r.undo()
    expect(active(store)).toHaveLength(4)
  })

  it('Undo puts back the same archive state and the exact order, in memory and IndexedDB', async () => {
    const { db, store } = await make(dataWith({ habits: four() }))
    const before = habits(store).map((h) => ({ ...h }))
    const r = await store.archiveHabits(['a', 'c'], D.tue)
    await r.undo()
    expect(habits(store).map((h) => ({ ...h })).sort((x, y) => x.order - y.order)).toEqual(before)
    expect((await loadAll(db)).habits).toEqual(before)
  })

  it('Undo leaves later edits alone and keeps the order contiguous', async () => {
    const { store } = await make(dataWith({ habits: four() }))
    const r = await store.archiveHabits(['a', 'b'], D.tue)
    store.updateHabit({ ...active(store)[0], name: 'Renamed' })
    store.addHabit(mk('e', 2, { createdAt: '2026-12-01' }))
    await r.undo()
    expect(active(store).map((h) => h.order)).toEqual([0, 1, 2, 3, 4])
    expect(ids(active(store))).toEqual(expect.arrayContaining(['a', 'b', 'c', 'd', 'e']))
    expect(habits(store).find((h) => h.id === 'c')?.name).toBe('Renamed')
  })

  it('finalizes a running timer like a single archive, and Undo brings the timer back', async () => {
    const t = mk('t', 0, { type: 'timer', minutes: 2 })
    const { db, store } = await make(dataWith({ habits: [t, mk('b', 1)] }))
    store.startTimer(t, D.fri, 1_000_000)
    const r = await store.archiveHabits(['t'], D.fri, 1_000_000 + 30_000)
    expect(store.getSnapshot().timer).toBeNull()
    expect(await db.kv.get('timer')).toBeUndefined()
    expect(store.getSnapshot().data.logs.find((l) => l.habitId === 't')?.seconds).toBe(30)
    await r.undo()
    expect(store.getSnapshot().timer).toEqual({ habitId: 't', date: D.fri, startedAt: 1_000_000 })
    expect((await db.kv.get('timer'))?.value).toEqual({ habitId: 't', date: D.fri, startedAt: 1_000_000 })
    expect(store.getSnapshot().data.logs.find((l) => l.habitId === 't')).toBeUndefined()
  })

  it('matches what archiving one at a time does to challenges, and Undo reopens them', async () => {
    const a = mk('a', 0), b = mk('b', 1)
    const ch = challenge({ id: 'c1', name: 'Seven days', length: 7, habitIds: ['a', 'b'], startsAt: D.mon })
    const { store } = await make(dataWith({ habits: [a, b], logs: [...doneLogs('a', D.mon), ...doneLogs('b', D.mon)], challenges: [ch] }))
    const r = await store.archiveHabits(['a', 'b'], D.tue)
    expect(store.getSnapshot().data.challenges[0]).toMatchObject({ endedAt: D.tue, endReason: 'habits-removed' })
    await r.undo()
    expect(store.getSnapshot().data.challenges[0]).toEqual(ch)
  })

  it('drops archived habits out of a running challenge that keeps others, and Undo restores the set', async () => {
    const ch = challenge({ id: 'c1', name: 'Seven days', length: 7, habitIds: ['a', 'b', 'c'], startsAt: D.mon })
    const { store } = await make(dataWith({ habits: four().slice(0, 3), logs: [...doneLogs('a', D.mon), ...doneLogs('b', D.mon), ...doneLogs('c', D.mon)], challenges: [ch] }))
    const r = await store.archiveHabits(['b'], D.tue)
    expect(store.getSnapshot().data.challenges[0].habitIds).toEqual(['a', 'c'])
    await r.undo()
    expect(store.getSnapshot().data.challenges[0].habitIds).toEqual(['a', 'b', 'c'])
  })
})

describe('bulk pause and resume', () => {
  it('pauses several habits from today in one commit, skipping archived and already paused ones', async () => {
    const hs = [mk('a', 0), mk('b', 1, { pauses: [{ from: D.mon }] }), mk('c', 2, { archivedAt: D.mon }), mk('d', 3)]
    const { db, store } = await make(dataWith({ habits: hs }))
    let commits = 0
    store.subscribe(() => { commits++ })
    const r = await store.pauseHabits(['a', 'b', 'c', 'd'], D.wed)
    expect(r.changed).toEqual(['a', 'd'])
    expect(r.skipped).toEqual([{ id: 'b', reason: 'already' }, { id: 'c', reason: 'archived' }])
    expect(commits).toBe(1)
    expect(habits(store).find((h) => h.id === 'a')?.pauses).toEqual([{ from: D.wed }])
    expect((await loadAll(db)).habits.find((h) => h.id === 'd')?.pauses).toEqual([{ from: D.wed }])
  })

  it('resumes only the paused ones, and a pause that began today simply disappears', async () => {
    const hs = [mk('a', 0, { pauses: [{ from: D.mon }] }), mk('b', 1), mk('c', 2, { pauses: [{ from: D.wed }] })]
    const { store } = await make(dataWith({ habits: hs }))
    const r = await store.resumeHabits(['a', 'b', 'c'], D.wed)
    expect(r.changed).toEqual(['a', 'c'])
    expect(r.skipped).toEqual([{ id: 'b', reason: 'already' }])
    expect(habits(store).find((h) => h.id === 'a')?.pauses).toEqual([{ from: D.mon, to: D.tue }])
    expect(habits(store).find((h) => h.id === 'c')?.pauses).toBeUndefined()
  })

  it('Undo restores every previous pause list', async () => {
    const hs = [mk('a', 0, { pauses: [{ from: '2026-11-10', to: '2026-11-12' }] }), mk('b', 1)]
    const { db, store } = await make(dataWith({ habits: hs }))
    const before = habits(store).map((h) => ({ ...h }))
    const r = await store.pauseHabits(['a', 'b'], D.wed)
    expect(habits(store).every((h) => h.pauses?.some((p) => p.from === D.wed))).toBe(true)
    await r.undo()
    expect(habits(store).map((h) => ({ ...h }))).toEqual(before)
    expect((await loadAll(db)).habits.sort((x, y) => x.order - y.order)).toEqual(before)
  })

  it('Undo does not overwrite a pause that was changed afterwards', async () => {
    const { store } = await make(dataWith({ habits: [mk('a', 0), mk('b', 1)] }))
    const r = await store.pauseHabits(['a', 'b'], D.wed)
    await store.resumeHabits(['a'], D.thu)
    await r.undo()
    expect(habits(store).find((h) => h.id === 'a')?.pauses).toEqual([{ from: D.wed, to: D.wed }])
    expect(habits(store).find((h) => h.id === 'b')?.pauses).toBeUndefined()
  })
})

describe('bulk move to Season', () => {
  const s1 = season({ id: 's1', name: 'Spring', habitIds: ['a'] })
  const s2 = season({ id: 's2', name: 'Summer', habitIds: ['b'] })
  const base = () => dataWith({ habits: [mk('a', 0, { seasonId: 's1' }), mk('b', 1, { seasonId: 's2' }), mk('c', 2), mk('d', 3), mk('e', 4, { archivedAt: D.mon })], seasons: [s1, s2] })

  it('moves free habits, and reports the ones in another Season, already there, or archived', async () => {
    const { db, store } = await make(base())
    const r = await store.assignHabitsToSeason(['a', 'b', 'c', 'd', 'e'], 's1')
    expect(r.changed).toEqual(['c', 'd'])
    expect(r.skipped).toEqual([{ id: 'a', reason: 'already' }, { id: 'b', reason: 'other-season' }, { id: 'e', reason: 'archived' }])
    expect(habits(store).filter((h) => h.seasonId === 's1').map((h) => h.id).sort()).toEqual(['a', 'c', 'd'])
    expect(store.getSnapshot().data.seasons.find((s) => s.id === 's1')?.habitIds).toEqual(['a', 'c', 'd'])
    expect((await loadAll(db)).seasons.find((s) => s.id === 's1')?.habitIds).toEqual(['a', 'c', 'd'])
    expect(store.getSnapshot().data.seasons.find((s) => s.id === 's2')?.habitIds).toEqual(['b'])
  })

  it('Undo takes them out again and leaves the rest of the Season alone', async () => {
    const { db, store } = await make(base())
    const r = await store.assignHabitsToSeason(['c', 'd'], 's1')
    await r.undo()
    expect(habits(store).find((h) => h.id === 'c')?.seasonId).toBeUndefined()
    expect(habits(store).find((h) => h.id === 'a')?.seasonId).toBe('s1')
    expect(store.getSnapshot().data.seasons.find((s) => s.id === 's1')?.habitIds).toEqual(['a'])
    expect((await loadAll(db)).seasons.find((s) => s.id === 's1')?.habitIds).toEqual(['a'])
  })

  it('refuses a Season that does not exist, and changes nothing when nothing qualifies', async () => {
    const { store } = await make(base())
    await expect(store.assignHabitsToSeason(['c'], 'zzz')).rejects.toThrow('existing Season')
    const r = await store.assignHabitsToSeason(['b'], 's1')
    expect(r.changed).toEqual([])
    expect(habits(store).find((h) => h.id === 'b')?.seasonId).toBe('s2')
  })
})
