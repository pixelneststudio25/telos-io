import { describe, expect, it } from 'vitest'
import { freshStartAccount } from '../src/lib/freshStart'
import { syncOnce, type Remote, type Row, type StateStore, type SyncState } from '../src/lib/sync'
import { levelView } from '../src/domain/level'
import { parseBackup, serializeBackup } from '../src/state/backup'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { emptyData, type Data } from '../src/domain/types'
import { dataWith, doneOn, habit } from './helpers'

let clock = Date.parse('2026-12-20T09:00:00.000Z')
const now = () => new Date((clock += 1000)).toISOString()
const day = (d: number) => { clock = Date.parse(`2026-12-${d}T09:00:00.000Z`) }

/** The rules of supabase/migrations/20261225000000_sync.sql: newest edit wins, no history from before a reset. */
function server() {
  const rows = new Map<string, Row>()
  let seq = 0
  let resetAt: string | null = null
  const history = (r: Row) => ['log', 'shield', 'challenge'].includes(r.kind)
  const net = { up: true, resetFails: false }
  const need = () => { if (!net.up) throw new Error('offline') }
  const remote: Remote = {
    pull: async (cursor) => { need(); return structuredClone([...rows.values()].filter((r) => r.server_seq! > cursor).sort((a, b) => a.server_seq! - b.server_seq!)) },
    push: async (list) => {
      need()
      for (const r of structuredClone(list)) {
        const key = `${r.kind}/${r.id}`, old = rows.get(key)
        if (!r.deleted_at && history(r) && resetAt && Date.parse(r.edited_at) <= Date.parse(resetAt)) continue
        if (old && Date.parse(r.edited_at) < Date.parse(old.edited_at)) continue
        rows.set(key, { ...r, server_seq: ++seq })
      }
    },
    resetAt: async () => { need(); return resetAt },
    freshStart: async () => {
      need()
      if (net.resetFails) throw new Error('rpc failed')
      resetAt = now()
      for (const [key, r] of rows) if (history(r) && !r.deleted_at) rows.set(key, { ...r, data: {}, deleted_at: resetAt, edited_at: resetAt, server_seq: ++seq })
      return resetAt
    },
  }
  const liveLogs = () => [...rows.values()].filter((r) => r.kind === 'log' && !r.deleted_at).map((r) => r.id).sort()
  return { remote, rows, net, liveLogs }
}

let n = 0
async function phone(data: Data) {
  const db = new TelosDB(`fresh-${n++}`)
  await replaceAll(db, data)
  const store = new Store(db, structuredClone(data))
  let saved: SyncState | undefined
  let live = false
  const states: StateStore = { load: async () => (live ? structuredClone(saved) : undefined), begin: () => { live = true }, save: async (s) => { saved = structuredClone(s) } }
  return { store, states, data: () => store.getSnapshot().data }
}
type Phone = Awaited<ReturnType<typeof phone>>

const start = () => dataWith({
  habits: [habit({ createdAt: '2026-12-01' })],
  logs: doneOn('2026-12-01', '2026-12-02'),
  notes: [{ date: '2026-12-02', text: 'a day' }],
  settings: { ...dataWith().settings, onboarded: true, rewards: { badgesSeen: ['streak-7'], levelSeen: 3 } },
})

async function pair() {
  day(20)
  const cloud = server()
  const a = await phone(start())
  const b = await phone(emptyData())
  const sync = (p: Phone) => syncOnce(p.store, 'u', cloud.remote, p.states, now)
  await sync(a); await sync(b)
  const reset = () => freshStartAccount(a.store, 'u', cloud.remote, a.states, now)
  /** The app syncs after every change; with no connection that attempt fails. */
  const offline = async (p: Phone, change: () => void) => { cloud.net.up = false; change(); await expect(sync(p)).rejects.toThrow('offline'); cloud.net.up = true }
  return { cloud, a, b, sync, reset, offline }
}
const tick = (p: Phone, date: string) => p.store.toggleDone(p.data().habits[0], date)
const expectFresh = (p: Phone, createdAt = '2026-12-23') => {
  expect(p.data().logs).toEqual([])
  expect(p.data().habits[0].createdAt).toBe(createdAt)
  expect(levelView(p.data()).level).toBe(0)
  expect(p.data().notes).toHaveLength(1)
}

describe('time of an offline change', () => {
  it('is when it was made, so it does not beat a later edit from another device', async () => {
    const { a, b, sync, offline } = await pair()
    day(21)
    await offline(b, () => b.store.updateHabit({ ...b.data().habits[0], name: 'Older' }))
    day(22)
    a.store.updateHabit({ ...a.data().habits[0], name: 'Newer' }); await sync(a)
    day(23)
    await sync(b)
    expect(b.data().habits[0].name).toBe('Newer')
  })
})

describe('Fresh start across devices', () => {
  it('clears this device and the account', async () => {
    const { cloud, a, reset } = await pair()
    day(23); await reset()
    expectFresh(a)
    expect(cloud.liveLogs()).toEqual([])
  })
  it('cannot be undone by a device that was offline, with old ticks, an edited habit and an old level', async () => {
    const { cloud, a, b, sync, reset, offline } = await pair()
    day(21)
    await offline(b, () => { tick(b, '2026-12-21'); b.store.updateHabit({ ...b.data().habits[0], name: 'Renamed' }); void b.store.updateSettings({ weekStart: 0 }) })
    day(23); await reset()
    day(24); await sync(b); await sync(a); await sync(b)
    for (const p of [a, b]) {
      expectFresh(p)
      // The reset is the newer edit of every habit, so a rename made before it gives way.
      expect(p.data().habits[0].name).toBe('Read')
      expect(p.data().settings.rewards).toEqual({ badgesSeen: [], levelSeen: 0 })
    }
    expect(cloud.liveLogs()).toEqual([])
  })
  it('keeps a habit edit made offline after the reset, without its old start date', async () => {
    const { a, b, sync, reset, offline } = await pair()
    day(23); await reset()
    day(24)
    await offline(b, () => b.store.updateHabit({ ...b.data().habits[0], name: 'Renamed' }))
    day(25); await sync(b); await sync(a)
    for (const p of [a, b]) { expectFresh(p); expect(p.data().habits[0].name).toBe('Renamed') }
  })
  it('keeps history logged after the reset on a device that had not heard of it', async () => {
    const { cloud, a, b, sync, reset, offline } = await pair()
    day(23); await reset()
    day(24)
    await offline(b, () => tick(b, '2026-12-24'))
    day(25); await sync(b); await sync(a)
    for (const p of [a, b]) expect(p.data().logs.map((l) => l.date)).toEqual(['2026-12-24'])
    expect(cloud.liveLogs()).toEqual(['h1|2026-12-24'])
  })
  it('is finished by the next sync when the app closed right after the account was reset', async () => {
    const { cloud, a, b, sync } = await pair()
    day(23); await cloud.remote.freshStart!()
    day(24); await sync(a); await sync(b)
    expectFresh(a); expectFresh(b)
    expect(a.data().settings.historyFrom).toBe('2026-12-23')
  })
  it('stops a running timer that began before it', async () => {
    const { a, b, sync, reset } = await pair()
    day(21); b.store.startTimer(b.data().habits[0], '2026-12-21', clock)
    day(23); await reset(); await sync(b)
    expect(a.store.getSnapshot().timer).toBeNull()
    expect(b.store.getSnapshot().timer).toBeNull()
  })
  it('changes nothing when the account cannot be reset', async () => {
    const { cloud, a, reset } = await pair()
    const kept = structuredClone(a.data())
    cloud.net.resetFails = true
    await expect(reset()).rejects.toThrow('rpc failed')
    cloud.net.up = false
    await expect(reset()).rejects.toThrow('offline')
    expect(a.data()).toEqual(kept)
  })
  it('restoring the earlier backup brings the history back everywhere, including to a device that never saw the reset', async () => {
    const { cloud, a, b, sync, reset } = await pair()
    const backup = serializeBackup(a.data())
    day(23); await reset()
    const c = b // has not synced since before the reset
    day(24); await a.store.restoreFromBackup(parseBackup(backup, '2026-12-24')); await sync(a)
    expect(cloud.liveLogs()).toEqual(['h1|2026-12-01', 'h1|2026-12-02'])
    day(25); await sync(c); await sync(a)
    for (const p of [a, c]) {
      expect(p.data().logs.map((l) => l.date).sort()).toEqual(['2026-12-01', '2026-12-02'])
      expect(p.data().habits[0].createdAt).toBe('2026-12-01')
      expect(p.data().settings.rewards?.levelSeen).toBe(3)
      expect(p.data().settings.historyFrom).toBeUndefined()
    }
  })
  it('restores signed out too', async () => {
    const p = await phone(start())
    const backup = serializeBackup(p.data())
    await p.store.freshStart('2026-12-23')
    expectFresh(p)
    await p.store.restoreFromBackup(parseBackup(backup, '2026-12-23'))
    expect(p.data()).toEqual(start())
  })
})
