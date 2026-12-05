import { TelosDB, loadAll, replaceAll, runMigrationIfNeeded, LEGACY_KEY } from '../src/state/db'
import { emptyData } from '../src/domain/types'
import { challenge, habit } from './helpers'

let n = 0
const fresh = () => new TelosDB(`test-${n++}`)

describe('db', () => {
  it('stores and reloads everything', async () => {
    const db = fresh()
    const d = emptyData()
    d.habits = [habit({ id: 'b', order: 1 }), habit({ id: 'a', order: 0 })]
    d.logs = [{ habitId: 'a', date: '2026-12-01', done: true }]
    d.habitNotes = [{ id: 'n1', habitId: 'a', date: '2026-12-01', text: 'Felt focused', createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z' }]
    d.challenges = [challenge({ id: 'c2', startsAt: '2026-12-02' }), challenge({ id: 'c1', startsAt: '2026-11-01', endedAt: '2026-11-05', endReason: 'stopped', intention: 'Calm' })]
    d.settings.name = 'Daniel'
    await replaceAll(db, d)
    const back = await loadAll(db)
    expect(back.habits.map((h) => h.id)).toEqual(['a', 'b'])
    expect(back.logs).toEqual(d.logs)
    expect(back.habitNotes).toEqual(d.habitNotes)
    expect(back.challenges.map((c) => c.id)).toEqual(['c1', 'c2'])
    expect(back.challenges.find((c) => c.id === 'c1')).toEqual(d.challenges[1])
    expect(back.settings.name).toBe('Daniel')
  })
  it('migrates legacy localStorage once and keeps the original', async () => {
    const db = fresh()
    const store = { [LEGACY_KEY]: JSON.stringify({ habits: [{ id: 'a', name: 'Pray', days: [1], goal: 1 }], logs: { a: { '2026-12-01': 1 } } }) }
    const storage = { getItem: (k: string) => (store as Record<string, string>)[k] ?? null }
    expect(await runMigrationIfNeeded(db, storage, '2026-12-03')).toBe(true)
    expect((await loadAll(db)).habits).toHaveLength(1)
    expect(await runMigrationIfNeeded(db, storage, '2026-12-03')).toBe(false)
    expect(store[LEGACY_KEY]).toBeTruthy()
  })
  it('survives unreadable legacy data and starts clean', async () => {
    const db = fresh()
    expect(await runMigrationIfNeeded(db, { getItem: () => '{broken' }, '2026-12-03')).toBe(false)
    expect((await loadAll(db)).habits).toEqual([])
  })
  it('does nothing when there is no legacy data', async () => {
    expect(await runMigrationIfNeeded(fresh(), { getItem: () => null }, '2026-12-03')).toBe(false)
  })
})

describe('Dexie v1 to v2 schema upgrade', () => {
  it('adds habitNotes without rewriting existing habit and history tables', async () => {
    const name = `upgrade-${n++}`
    const old = new TelosDB(name)
    // Create a real v1 database by opening it at version 1.
    old.close()
    const Dexie = (await import('dexie')).default
    const legacy = new Dexie(name)
    legacy.version(1).stores({ habits: 'id,archivedAt', logs: '[habitId+date],habitId,date', notes: 'date', seasons: 'id', shields: '[habitId+date]', kv: 'key' })
    await legacy.open()
    await legacy.table('habits').put(habit({ id: 'keep', seasonId: undefined }))
    await legacy.table('logs').put({ habitId: 'keep', date: '2026-12-01', done: true })
    await legacy.table('notes').put({ date: '2026-12-01', text: 'Keep this day note' })
    legacy.close()
    const upgraded = new TelosDB(name)
    await upgraded.open()
    expect(await upgraded.habits.get('keep')).toMatchObject({ id: 'keep' })
    expect(await upgraded.logs.get(['keep', '2026-12-01'])).toMatchObject({ done: true })
    expect(await upgraded.notes.get('2026-12-01')).toEqual({ date: '2026-12-01', text: 'Keep this day note' })
    expect(await upgraded.habitNotes.count()).toBe(0)
    upgraded.close()
  })
})

describe('Dexie v2 to v3 schema upgrade', () => {
  it('adds challenges and leaves every existing table and row untouched', async () => {
    const name = `upgrade-v3-${n++}`
    const Dexie = (await import('dexie')).default
    const legacy = new Dexie(name)
    legacy.version(1).stores({ habits: 'id,archivedAt', logs: '[habitId+date],habitId,date', notes: 'date', seasons: 'id', shields: '[habitId+date]', kv: 'key' })
    legacy.version(2).stores({ habits: 'id,archivedAt,seasonId', logs: '[habitId+date],habitId,date', notes: 'date', seasons: 'id,startsAt,endsAt', shields: '[habitId+date]', habitNotes: 'id,habitId,date,[habitId+date]', kv: 'key' })
    await legacy.open()
    await legacy.table('habits').put(habit({ id: 'keep' }))
    await legacy.table('logs').put({ habitId: 'keep', date: '2026-12-01', done: true })
    await legacy.table('seasons').put({ id: 's1', name: 'Spring', startsAt: '2026-11-01', endsAt: '2026-12-31', habitIds: ['keep'] })
    await legacy.table('habitNotes').put({ id: 'n1', habitId: 'keep', date: '2026-12-01', text: 'Kept', createdAt: 'x', updatedAt: 'x' })
    await legacy.table('kv').put({ key: 'settings', value: { name: 'Dan' } })
    legacy.close()
    const upgraded = new TelosDB(name)
    await upgraded.open()
    expect(await upgraded.habits.get('keep')).toMatchObject({ id: 'keep' })
    expect(await upgraded.logs.get(['keep', '2026-12-01'])).toMatchObject({ done: true })
    expect(await upgraded.seasons.get('s1')).toMatchObject({ name: 'Spring' })
    expect(await upgraded.habitNotes.get('n1')).toMatchObject({ text: 'Kept' })
    expect((await loadAll(upgraded)).settings.name).toBe('Dan')
    expect(await upgraded.challenges.count()).toBe(0)
    await upgraded.challenges.add(challenge({ id: 'new' }))
    expect(await upgraded.challenges.where('startsAt').equals('2026-11-01').count()).toBe(1)
    upgraded.close()
  })
})
