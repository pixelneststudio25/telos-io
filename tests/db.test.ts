import { TelosDB, loadAll, replaceAll, runMigrationIfNeeded, LEGACY_KEY } from '../src/state/db'
import { emptyData } from '../src/domain/types'
import { habit } from './helpers'

let n = 0
const fresh = () => new TelosDB(`test-${n++}`)

describe('db', () => {
  it('stores and reloads everything', async () => {
    const db = fresh()
    const d = emptyData()
    d.habits = [habit({ id: 'b', order: 1 }), habit({ id: 'a', order: 0 })]
    d.logs = [{ habitId: 'a', date: '2026-12-01', done: true }]
    d.settings.name = 'Daniel'
    await replaceAll(db, d)
    const back = await loadAll(db)
    expect(back.habits.map((h) => h.id)).toEqual(['a', 'b'])
    expect(back.logs).toEqual(d.logs)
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
