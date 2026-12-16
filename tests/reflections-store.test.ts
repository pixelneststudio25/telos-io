// @vitest-environment jsdom
import Dexie from 'dexie'
import { parseBackup, serializeBackup } from '../src/state/backup'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { REFLECTION_MAX, type Reflection } from '../src/domain/types'
import { dataWith, habit } from './helpers'

const r = (p: Partial<Reflection> = {}): Reflection => ({ id: 'r1', date: '2026-12-02', promptId: 'day-helped', chips: ['plan'], text: 'A small start helped.', createdAt: '2026-12-02T20:00:00.000Z', updatedAt: '2026-12-02T20:00:00.000Z', ...p })
let n = 0
const make = async (data = dataWith({ habits: [habit({ id: 'a' })] })) => {
  const db = new TelosDB(`refl-${n++}`)
  await replaceAll(db, data)
  return { db, store: new Store(db, data) }
}
const saved = async (db: TelosDB) => (await loadAll(db)).reflections
const mem = (s: Store) => s.getSnapshot().data.reflections

describe('reflections in the store', () => {
  it('adds one, shows it at once and saves it', async () => {
    const { db, store } = await make()
    await store.addReflection(r())
    expect(mem(store)).toEqual([r()])
    expect(await saved(db)).toEqual([r()])
  })
  it('trims the words, caps them at 500 and de-duplicates the chips', async () => {
    const { db, store } = await make()
    await store.addReflection(r({ text: `  ${'x'.repeat(600)}  `, chips: ['a', 'a', 'b'] }))
    expect(mem(store)[0].text).toHaveLength(REFLECTION_MAX)
    expect(mem(store)[0].chips).toEqual(['a', 'b'])
    expect((await saved(db))[0].text).toHaveLength(REFLECTION_MAX)
  })
  it('refuses an answer with no words, in memory and on disk', async () => {
    const { db, store } = await make()
    await expect(store.addReflection(r({ text: '   ' }))).rejects.toThrow()
    expect(mem(store)).toEqual([])
    expect(await saved(db)).toEqual([])
  })
  it('edits an answer and refuses to blank it', async () => {
    const { db, store } = await make(dataWith({ reflections: [r()] }))
    await store.updateReflection(r({ text: 'Better words', updatedAt: '2026-12-02T21:00:00.000Z' }))
    expect(mem(store)[0].text).toBe('Better words')
    expect((await saved(db))[0].text).toBe('Better words')
    await expect(store.updateReflection(r({ text: '' }))).rejects.toThrow()
    expect(mem(store)[0].text).toBe('Better words')
  })
  it('does nothing when editing an id that does not exist', async () => {
    const { db, store } = await make()
    await store.updateReflection(r({ id: 'nope' }))
    expect(mem(store)).toEqual([])
    expect(await saved(db)).toEqual([])
  })
  it('delete keeps the row for sync but clears the words and chips', async () => {
    const { db, store } = await make(dataWith({ reflections: [r()] }))
    await store.deleteReflection('r1', '2026-12-03T08:00:00.000Z')
    const row = (await saved(db))[0]
    expect(row).toMatchObject({ id: 'r1', text: '', chips: [], deletedAt: '2026-12-03T08:00:00.000Z', updatedAt: '2026-12-03T08:00:00.000Z' })
    expect(mem(store)[0]).toEqual(row)
    expect(JSON.stringify(await saved(db))).not.toContain('small start')
  })
  it('deleting twice, or an unknown id, changes nothing', async () => {
    const { store } = await make(dataWith({ reflections: [r()] }))
    await store.deleteReflection('r1', '2026-12-03T08:00:00.000Z')
    const after = mem(store)
    await store.deleteReflection('r1', '2026-12-04T08:00:00.000Z')
    await store.deleteReflection('nope')
    expect(mem(store)).toEqual(after)
  })
  it('Undo brings the original back by saving it again with deletedAt cleared', async () => {
    const original = r()
    const { db, store } = await make(dataWith({ reflections: [original] }))
    await store.deleteReflection('r1')
    await store.updateReflection({ ...original, deletedAt: null })
    expect(mem(store)[0]).toMatchObject({ text: original.text, chips: ['plan'], deletedAt: null })
    expect((await saved(db))[0].text).toBe(original.text)
  })
  it('survives a restart: loadAll returns them', async () => {
    const { db, store } = await make()
    await store.addReflection(r({ id: 'x1' })); await store.addReflection(r({ id: 'x2', date: '2026-12-03' }))
    expect((await loadAll(db)).reflections.map((x) => x.id).sort()).toEqual(['x1', 'x2'])
  })
  it('restore carries reflections from a backup, and replaces the ones that were there', async () => {
    const { db, store } = await make(dataWith({ reflections: [r({ id: 'old', text: 'Old words' })] }))
    const incoming = parseBackup(serializeBackup(dataWith({ habits: [habit({ id: 'a' })], reflections: [r({ id: 'new' })] })), '2026-12-10')
    await store.restoreFromBackup(incoming)
    expect(mem(store).map((x) => x.id)).toEqual(['new'])
    expect((await saved(db)).map((x) => x.id)).toEqual(['new'])
  })
  it('restoring a backup from before reflections empties them, as a restore replaces everything', async () => {
    const { db, store } = await make(dataWith({ reflections: [r()] }))
    const o = JSON.parse(serializeBackup(dataWith({ habits: [habit({ id: 'a' })] }))); o.version = 6; delete o.data.reflections
    await store.restoreFromBackup(parseBackup(JSON.stringify(o), '2026-12-10'))
    expect(mem(store)).toEqual([])
    expect(await saved(db)).toEqual([])
  })
  it('Erase all removes them', async () => {
    const { db, store } = await make(dataWith({ reflections: [r()] }))
    await store.eraseAll(undefined)
    expect(mem(store)).toEqual([])
    expect(await saved(db)).toEqual([])
  })
})

describe('Dexie v4 to v5', () => {
  it('adds the reflections table and leaves every existing table and row alone', async () => {
    const name = `refl-upgrade-${n++}`
    const legacy = new Dexie(name)
    legacy.version(1).stores({ habits: 'id,archivedAt', logs: '[habitId+date],habitId,date', notes: 'date', seasons: 'id', shields: '[habitId+date]', kv: 'key' })
    legacy.version(2).stores({ habits: 'id,archivedAt,seasonId', logs: '[habitId+date],habitId,date', notes: 'date', seasons: 'id,startsAt,endsAt', shields: '[habitId+date]', habitNotes: 'id,habitId,date,[habitId+date]', kv: 'key' })
    legacy.version(3).stores({ challenges: 'id,startsAt' })
    legacy.version(4).stores({ tombstones: 'id' })
    await legacy.open()
    await legacy.table('habits').put(habit({ id: 'keep' }))
    await legacy.table('logs').put({ habitId: 'keep', date: '2026-12-01', done: true })
    await legacy.table('habitNotes').put({ id: 'n1', habitId: 'keep', date: '2026-12-01', text: 'Kept', createdAt: 'x', updatedAt: 'x' })
    await legacy.table('tombstones').put({ id: 'gone', kind: 'habit', deletedAt: 'x' })
    legacy.close()
    const upgraded = new TelosDB(name)
    await upgraded.open()
    expect(await upgraded.habits.get('keep')).toMatchObject({ id: 'keep' })
    expect(await upgraded.logs.get(['keep', '2026-12-01'])).toMatchObject({ done: true })
    expect(await upgraded.habitNotes.get('n1')).toMatchObject({ text: 'Kept' })
    expect(await upgraded.tombstones.get('gone')).toBeTruthy()
    expect(await upgraded.reflections.count()).toBe(0)
    await upgraded.reflections.add(r())
    expect(await upgraded.reflections.where('date').equals('2026-12-02').count()).toBe(1)
    upgraded.close()
  })
})
