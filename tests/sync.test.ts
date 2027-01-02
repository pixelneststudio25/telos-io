import { describe, expect, it } from 'vitest'
import { syncOnce, type Remote, type Row, type StateStore, type SyncState } from '../src/lib/sync'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { emptyData, type Data } from '../src/domain/types'
import { dataWith, doneOn, habit } from './helpers'

const full = () => dataWith({ habits: [habit()], logs: doneOn('2026-12-01', '2026-12-02') })

/** Behaves like the records table: newest edit wins, each write gets the next number. */
function server() {
  const rows = new Map<string, Row>()
  let seq = 0
  const remote: Remote = {
    pull: async (cursor) => structuredClone([...rows.values()].filter((r) => r.server_seq! > cursor).sort((a, b) => a.server_seq! - b.server_seq!).slice(0, 500)),
    push: async (list) => {
      for (const r of structuredClone(list)) {
        const old = rows.get(`${r.kind}/${r.id}`)
        if (!old || r.edited_at >= old.edited_at) rows.set(`${r.kind}/${r.id}`, { ...r, server_seq: ++seq })
      }
    },
  }
  return { remote, rows }
}
let n = 0
async function phone(data: Data) {
  const db = new TelosDB(`sync-${n++}`)
  await replaceAll(db, data)
  const store = new Store(db, structuredClone(data))
  let saved: SyncState | undefined
  let live = false
  const states: StateStore = { load: async () => (live ? structuredClone(saved) : undefined), begin: () => { live = true }, save: async (s) => { saved = structuredClone(s) } }
  return { db, store, states, erase: async () => { await store.eraseAll({ removeItem: () => { live = false } }) } }
}
const at = (minute: number) => () => `2026-12-25T10:${String(minute).padStart(2, '0')}:00.000Z`
const names = (s: Store) => s.getSnapshot().data.habits.map((h) => h.name)

async function pair() {
  const cloud = server()
  const a = await phone(full())
  const b = await phone(emptyData())
  const sync = (p: typeof a, minute: number) => syncOnce(p.store, 'u', cloud.remote, p.states, at(minute))
  await sync(a, 1)
  await sync(b, 2)
  return { cloud, a, b, sync }
}

describe('sync', () => {
  it('brings an empty phone up to date without overwriting the account with its defaults', async () => {
    const { a, b } = await pair()
    expect(names(b.store)).toEqual(names(a.store))
    expect((await loadAll(b.db)).logs).toHaveLength(a.store.getSnapshot().data.logs.length)
  })
  it('keeps the later edit, whichever phone syncs first', async () => {
    const { a, b, sync } = await pair()
    const habit = a.store.getSnapshot().data.habits[0]
    b.store.updateHabit({ ...habit, name: 'Older' })
    const states = await b.states.load()
    const { markChanges } = await import('../src/lib/sync')
    const { toItems } = await import('../src/domain/syncRecords')
    markChanges(states!, toItems(b.store.getSnapshot().data), at(3)())
    await b.states.save(states!)
    a.store.updateHabit({ ...habit, name: 'Newer' })
    await sync(a, 4)
    await sync(b, 5)
    await sync(a, 6)
    expect(names(a.store)[0]).toBe('Newer')
    expect(names(b.store)[0]).toBe('Newer')
  })
  it('carries a change to a setting but leaves phone-only settings alone', async () => {
    const { a, b, sync } = await pair()
    await a.store.updateSettings({ name: 'Ada', haptics: false })
    await sync(a, 3)
    await sync(b, 4)
    expect(b.store.getSnapshot().data.settings).toMatchObject({ name: 'Ada', haptics: true })
  })
  it('never merges two phones that both have data', async () => {
    const { cloud, sync } = await pair()
    const c = await phone(full())
    const before = cloud.rows.size
    expect(await sync(c, 3)).toBe('needs-choice')
    expect(cloud.rows.size).toBe(before)
  })
  it('does not delete the account when a phone has been erased', async () => {
    const { cloud, a, b, sync } = await pair()
    await a.erase()
    await sync(a, 3)
    await sync(b, 4)
    expect([...cloud.rows.values()].every((r) => !r.deleted_at)).toBe(true)
    expect(names(a.store)).toEqual(names(b.store))
  })

  async function conflict() {
    const { cloud, a, b, sync } = await pair()
    const c = await phone(dataWith({ habits: [habit({ id: 'p1', name: 'read' })], logs: [{ habitId: 'p1', date: '2026-12-03', done: true }] }))
    const choose = (choice: 'combine' | 'account' | 'phone') => syncOnce(c.store, 'u', cloud.remote, c.states, at(3), { choice })
    return { cloud, a, b, c, sync, choose }
  }
  const ids = (s: Store) => s.getSnapshot().data.habits.map((h) => h.id).sort()

  it('describes both sides and flags matching names', async () => {
    const { cloud, c } = await conflict()
    let seen: unknown
    await syncOnce(c.store, 'u', cloud.remote, c.states, at(3), { onConflict: (x) => { seen = x } })
    expect(seen).toMatchObject({ phone: { habits: 1, days: 1 }, account: { habits: 1, days: 2 }, matches: ['read'] })
  })
  it('combines both on every device', async () => {
    const { a, c, sync, choose } = await conflict()
    expect(await choose('combine')).toBe('synced')
    await sync(a, 4)
    expect(ids(c.store)).toEqual(['h1', 'p1'])
    expect(ids(a.store)).toEqual(['h1', 'p1'])
    expect((await loadAll(c.db)).logs).toHaveLength(3)
  })
  it('replaces the phone with the account and leaves the account alone', async () => {
    const { cloud, c, choose } = await conflict()
    await choose('account')
    expect(ids(c.store)).toEqual(['h1'])
    expect([...cloud.rows.values()].some((r) => r.id.startsWith('p1') || r.deleted_at)).toBe(false)
  })
  it('replaces the account with the phone, even if another clock runs ahead', async () => {
    const { cloud, a, c, sync, choose } = await conflict()
    cloud.rows.get('habit/h1')!.edited_at = '2027-01-01T00:00:00.000Z'
    await choose('phone')
    await sync(a, 4)
    expect(ids(c.store)).toEqual(['p1'])
    expect(ids(a.store)).toEqual(['p1'])
  })
  it('never reuses a record from before an erase when the first send fails', async () => {
    const { cloud, a, b, sync } = await pair()
    await a.erase()
    await a.store.updateSettings({ name: 'New' })
    const broken: Remote = { pull: cloud.remote.pull, push: async () => { throw new Error('offline') } }
    await syncOnce(a.store, 'u', broken, a.states, at(3)).catch(() => {})
    await sync(a, 4)
    await sync(b, 5)
    expect([...cloud.rows.values()].every((r) => !r.deleted_at)).toBe(true)
    expect(ids(b.store)).toEqual(['h1'])
  })
})

describe('saved templates', () => {
  it('keeps the sets two devices saved before either had synced', async () => {
    const { a, b, sync } = await pair()
    const set = (id: string) => ({ id, name: id, group: 'Study', habits: [], at: 1 })
    await a.store.updateSettings({ templates: [set('one')] })
    await b.store.updateSettings({ templates: [set('two')] })
    await sync(a, 10)
    await sync(b, 11)
    await sync(a, 12)
    for (const p of [a, b]) expect(p.store.getSnapshot().data.settings.templates?.map((t) => t.id)).toEqual(['one', 'two'])
  })
})
