import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { emptyData } from '../src/domain/types'
import { dataWith, doneLogs, habit } from './helpers'

let n = 0
/** Restores and erases now mark whatever the data already holds as seen (Pass 9, R1), so nothing old is celebrated afterwards. */
const NOTHING_SEEN = { badgesSeen: [], levelSeen: 0 }
async function make(onError: (e: unknown) => void = () => {}) {
  const db = new TelosDB(`you-${n++}`)
  const data = dataWith({ habits: [habit({ id: 'a' })], logs: doneLogs('a', '2026-12-01', '2026-12-02'), notes: [{ date: '2026-12-02', text: 'Good' }], settings: { ...emptyData().settings, name: 'Daniel', theme: 'dark' } })
  await replaceAll(db, data)
  return { db, data, store: new Store(db, data, null, onError) }
}

describe('store: restore and erase', () => {
  it('restores a backup into memory and IndexedDB and returns what was there', async () => {
    const { db, data, store } = await make()
    const incoming = dataWith({ habits: [habit({ id: 'z', name: 'Walk' })] })
    const previous = await store.restoreFromBackup(incoming)
    expect(previous).toEqual(data)
    expect(store.getSnapshot().data).toEqual({ ...incoming, settings: { ...incoming.settings, rewards: NOTHING_SEEN } })
    expect((await loadAll(db)).habits.map((h) => h.id)).toEqual(['z'])
  })

  it('Undo is a second restore of the returned data', async () => {
    const { db, data, store } = await make()
    const previous = await store.restoreFromBackup(dataWith())
    await store.restoreFromBackup(previous!)
    expect(store.getSnapshot().data).toEqual({ ...data, settings: { ...data.settings, rewards: expect.anything() } })
    expect((await loadAll(db)).logs).toHaveLength(2)
  })

  it('erases everything, including settings and the per-device keys', async () => {
    const { db, store } = await make()
    const removed: string[] = []
    expect(await store.eraseAll({ removeItem: (k) => { removed.push(k) } })).toBe(true)
    const emptySeeded = { ...emptyData(), settings: { ...emptyData().settings, rewards: NOTHING_SEEN } }
    expect(store.getSnapshot().data).toEqual(emptySeeded)
    const stored = await loadAll(db)
    expect(stored.habits).toEqual([])
    expect(stored.logs).toEqual([])
    expect(stored.notes).toEqual([])
    expect(stored.settings).toEqual(emptySeeded.settings)
    expect(removed.sort()).toEqual(['telos.account', 'telos.auth', 'telos.carouselPlayed', 'telos.firstHint', 'telos.greetedOn', 'telos.insight.last', 'telos.installDismissed', 'telos.namePromptSeen', 'telos.notifyAsked', 'telos.sync', 'telos.tour', 'telos.v1'])
  })

  it('changes nothing and says so when the database cannot be written', async () => {
    const errors: unknown[] = []
    const { db, data, store } = await make((e) => errors.push(e))
    db.close()
    expect(await store.eraseAll({ removeItem: () => {} })).toBe(false)
    expect(await store.restoreFromBackup(dataWith())).toBeNull()
    expect(store.getSnapshot().data).toEqual(data)
    expect(errors).toHaveLength(2)
  })
})
