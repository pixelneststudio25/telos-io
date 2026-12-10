import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { parseBackup, serializeBackup, BackupError } from '../src/state/backup'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import type { Data } from '../src/domain/types'
import { challenge, D, dataWith, habit, season } from './helpers'

let n = 0
async function make(d: Data) {
  const db = new TelosDB(`delete-${n++}`)
  await replaceAll(db, d)
  return { db, store: new Store(db, d) }
}
const mk = (id: string, order: number, p = {}) => habit({ id, name: id.toUpperCase(), order, ...p })
const note = (id: string, habitId: string) => ({ id, habitId, date: D.mon, text: 'x', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' })
const base = () => dataWith({
  habits: [mk('a', 0), mk('x', 1, { archivedAt: D.mon, seasonId: 's1' }), mk('y', 2, { archivedAt: D.tue }), mk('z', 3, { archivedAt: D.tue })],
  logs: [
    { habitId: 'a', date: D.mon, done: true }, { habitId: 'x', date: D.mon, done: true }, { habitId: 'x', date: D.tue, done: true }, { habitId: 'y', date: D.mon, done: true },
  ],
  shields: [{ habitId: 'x', date: D.wed }, { habitId: 'a', date: D.wed }],
  habitNotes: [note('n1', 'x'), note('n2', 'a'), note('n3', 'y')],
  seasons: [season({ id: 's1', name: 'Spring', startsAt: '2026-11-01', endsAt: '2026-11-30', habitIds: ['x', 'a'] })],
})
const finished = challenge({ id: 'c9', name: 'Old', length: 7, habitIds: ['x', 'y'], startsAt: '2026-11-01', completedAt: '2026-11-07' })

describe('deleteArchivedHabits', () => {
  it('removes archived habits with their logs, shields and notes, in one commit, and leaves everything else', async () => {
    const { db, store } = await make(base())
    let commits = 0
    store.subscribe(() => { commits++ })
    const r = await store.deleteArchivedHabits(['x', 'y'], new Date('2026-12-10T10:00:00Z'))
    expect(r.deleted.sort()).toEqual(['x', 'y'])
    expect(commits).toBe(1)
    const d = store.getSnapshot().data
    expect(d.habits.map((h) => h.id).sort()).toEqual(['a', 'z'])
    expect(d.logs).toEqual([{ habitId: 'a', date: D.mon, done: true }])
    expect(d.shields).toEqual([{ habitId: 'a', date: D.wed }])
    expect(d.habitNotes.map((x) => x.id)).toEqual(['n2'])
    expect(d.seasons[0].habitIds).toEqual(['a'])
    const saved = await loadAll(db)
    expect(saved.habits.map((h) => h.id).sort()).toEqual(['a', 'z'])
    expect(saved.logs).toHaveLength(1)
    expect(saved.shields).toHaveLength(1)
    expect(saved.habitNotes.map((x) => x.id)).toEqual(['n2'])
    expect(saved.seasons[0].habitIds).toEqual(['a'])
    expect((await db.tombstones.toArray()).map((t) => [t.id, t.kind, t.deletedAt]).sort()).toEqual([['x', 'habit', '2026-12-10T10:00:00.000Z'], ['y', 'habit', '2026-12-10T10:00:00.000Z']])
  })

  it('never touches a habit that is not archived, and reports it', async () => {
    const { db, store } = await make(base())
    const r = await store.deleteArchivedHabits(['a', 'nope', 'z'])
    expect(r.deleted).toEqual(['z'])
    expect(r.skipped).toEqual([{ id: 'a', reason: 'not-archived' }, { id: 'nope', reason: 'missing' }])
    expect(store.getSnapshot().data.habits.some((h) => h.id === 'a')).toBe(true)
    expect(await db.tombstones.count()).toBe(1)
  })

  it('does nothing, and writes no tombstone, when nothing qualifies', async () => {
    const { db, store } = await make(base())
    let commits = 0
    store.subscribe(() => { commits++ })
    const r = await store.deleteArchivedHabits(['a'])
    expect(r.deleted).toEqual([])
    expect(commits).toBe(0)
    expect(await db.tombstones.count()).toBe(0)
  })

  it('leaves a finished challenge exactly as it was', async () => {
    const { store } = await make({ ...base(), challenges: [finished] })
    await store.deleteArchivedHabits(['x', 'y'])
    expect(store.getSnapshot().data.challenges[0]).toEqual(finished)
  })

  it('a backup taken after the delete can still be restored, finished challenge included', async () => {
    const { store } = await make({ ...base(), challenges: [finished] })
    await store.deleteArchivedHabits(['x', 'y'])
    const text = serializeBackup(store.getSnapshot().data)
    const back = parseBackup(text, D.fri)
    expect(back.challenges[0].habitIds).toEqual(['x', 'y'])
    expect(back.habits.map((h) => h.id).sort()).toEqual(['a', 'z'])
  })
})

describe('the backup check for challenges', () => {
  it('still refuses an open challenge that names a habit that does not exist', () => {
    const open = challenge({ id: 'o', name: 'Open', length: 7, habitIds: ['ghost'], startsAt: D.mon })
    const text = serializeBackup(dataWith({ habits: [mk('a', 0)], challenges: [open] }))
    expect(() => parseBackup(text, D.fri)).toThrow(BackupError)
  })
  it('still refuses a challenge with no habits at all', () => {
    const empty = challenge({ id: 'e', name: 'Empty', length: 7, habitIds: [], startsAt: D.mon, completedAt: D.tue })
    expect(() => parseBackup(serializeBackup(dataWith({ habits: [mk('a', 0)], challenges: [empty] })), D.fri)).toThrow(BackupError)
  })
})

describe('tombstones', () => {
  it('a restore drops the tombstone of a habit that comes back, and keeps the others', async () => {
    const { db, store } = await make(base())
    const withX = store.getSnapshot().data
    await store.deleteArchivedHabits(['x', 'y'])
    const restored = await store.restoreFromBackup({ ...withX, habits: withX.habits.filter((h) => h.id !== 'y' && h.id !== 'z') })
    expect(restored).not.toBeNull()
    expect((await db.tombstones.toArray()).map((t) => t.id)).toEqual(['y'])
  })

  it('Erase clears every tombstone', async () => {
    const { db, store } = await make(base())
    await store.deleteArchivedHabits(['x', 'y'])
    expect(await db.tombstones.count()).toBe(2)
    expect(await store.eraseAll(undefined)).toBe(true)
    expect(await db.tombstones.count()).toBe(0)
  })
})

describe('database version 4', () => {
  it('upgrades a version 3 database without losing anything', async () => {
    const name = `upgrade-${n++}`
    const old = new Dexie(name)
    old.version(1).stores({ habits: 'id,archivedAt', logs: '[habitId+date],habitId,date', notes: 'date', seasons: 'id', shields: '[habitId+date]', kv: 'key' })
    old.version(2).stores({ habits: 'id,archivedAt,seasonId', logs: '[habitId+date],habitId,date', notes: 'date', seasons: 'id,startsAt,endsAt', shields: '[habitId+date]', habitNotes: 'id,habitId,date,[habitId+date]', kv: 'key' })
    old.version(3).stores({ challenges: 'id,startsAt' })
    await old.table('habits').put(mk('keep', 0))
    await old.table('logs').put({ habitId: 'keep', date: D.mon, done: true })
    old.close()
    const db = new TelosDB(name)
    const d = await loadAll(db)
    expect(d.habits.map((h) => h.id)).toEqual(['keep'])
    expect(d.logs).toHaveLength(1)
    expect(await db.tombstones.count()).toBe(0)
    await db.tombstones.put({ id: 'k', kind: 'habit', deletedAt: '2026-12-10T00:00:00.000Z' })
    expect(await db.tombstones.count()).toBe(1)
  })
})
