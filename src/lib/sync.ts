import Dexie from 'dexie'
import { fromItems, splitKey, stable, toItems, type Items, type Kind } from '../domain/syncRecords'
import type { Store } from '../state/store'
import { setSyncStatus } from './syncStatus'
import { SYNC_KEY } from './account'

export interface Row { kind: Kind; id: string; data: unknown; edited_at: string; deleted_at: string | null; server_seq?: number }
export interface Remote {
  /** Rows that arrived after `cursor`, oldest first. */
  pull(cursor: number): Promise<Row[]>
  push(rows: Row[]): Promise<void>
}
/** What the server is known to hold (`h`), and when a change not yet sent was made (`at`). */
interface Entry { h: string; at?: string; del?: boolean }
export interface SyncState { userId: string; cursor: number; items: Record<string, Entry> }
export interface StateStore {
  /** Undefined before the first sync, and again after "Erase all data", so an erased phone never reads as deletions. */
  load(): Promise<SyncState | undefined>
  begin(): void
  save(state: SyncState): Promise<void>
}

export function dexieState(name = 'telos-sync'): StateStore {
  const db = new Dexie(name)
  db.version(1).stores({ state: '' })
  const table = db.table<SyncState, string>('state')
  return {
    load: async () => (localStorage.getItem(SYNC_KEY) ? table.get('sync') : undefined),
    begin: () => localStorage.setItem(SYNC_KEY, '1'),
    save: async (s) => { await table.put(s, 'sync') },
  }
}

const PAGE = 500
const hasContent = (keys: Iterable<string>) => [...keys].some((k) => !k.startsWith('settings/'))

/** Compares the app's data with what was last synced and stamps each difference with the time it was noticed. */
export function markChanges(state: SyncState, items: Items, now: string): void {
  for (const [key, value] of items) {
    const h = stable(value)
    const e = state.items[key]
    if (!e || e.del || e.h !== h) state.items[key] = { h, at: now }
  }
  for (const [key, e] of Object.entries(state.items)) if (!items.has(key) && !e.del) state.items[key] = { h: '', at: now, del: true }
}

async function pullAll(remote: Remote, cursor: number): Promise<{ rows: Row[]; cursor: number }> {
  const rows: Row[] = []
  for (;;) {
    const page = await remote.pull(cursor)
    rows.push(...page)
    if (page.length) cursor = page[page.length - 1].server_seq!
    if (page.length < PAGE) return { rows, cursor }
  }
}

export type SyncResult = 'synced' | 'needs-choice'

/** One round: take in what other devices did, then send what this one did. */
export async function syncOnce(store: Store, userId: string, remote: Remote, states: StateStore, now = () => new Date().toISOString()): Promise<SyncResult> {
  let state = await states.load()
  if (state && state.userId !== userId) state = undefined
  const first = !state
  state ??= { userId, cursor: 0, items: {} }

  const pulled = await pullAll(remote, state.cursor)
  if (!first && !(await states.load())) return 'synced' // erased while we were waiting: start over next round
  // No awaits between reading the app's data and writing the merge back, so a tap in between cannot be lost.
  const data = store.getSnapshot().data
  const items = toItems(data)
  if (first) {
    const cloudHasData = pulled.rows.some((r) => !r.deleted_at && r.kind !== 'settings')
    const phoneHasData = hasContent(items.keys())
    if (cloudHasData && phoneHasData) return 'needs-choice' // never merged silently: the choice screen comes with F4
    if (cloudHasData) for (const [key, value] of items) state.items[key] = { h: stable(value) } // empty phone: the account wins
    else markChanges(state, items, now())
    states.begin()
  } else markChanges(state, items, now())

  let changed = false
  for (const row of pulled.rows) {
    const key = `${row.kind}/${row.id}`
    const mine = state.items[key]
    if (mine?.at && Date.parse(mine.at) > Date.parse(row.edited_at)) continue // ours is newer and will be sent
    if (row.deleted_at) {
      changed = items.delete(key) || changed
      delete state.items[key]
    } else {
      const h = stable(row.data)
      if (!items.has(key) || stable(items.get(key)) !== h) { items.set(key, row.data); changed = true }
      state.items[key] = { h }
    }
  }
  state.cursor = pulled.cursor
  if (changed) await store.applySynced(fromItems(items, data))

  const pending = Object.entries(state.items).filter(([, e]) => e.at)
  for (let i = 0; i < pending.length; i += 200) {
    const batch = pending.slice(i, i + 200)
    await remote.push(batch.map(([key, e]) => ({ ...splitKey(key), data: e.del ? {} : JSON.parse(e.h), edited_at: e.at!, deleted_at: e.del ? e.at! : null })))
    for (const [key, e] of batch) { if (e.del) delete state.items[key]; else delete e.at }
    await states.save(state)
  }
  await states.save(state)
  return 'synced'
}

/** Keeps syncing while signed in: after changes, on return to the app and when the network comes back. */
export function startSync(store: Store, userId: string, remote: Remote, states: StateStore = dexieState(), delayMs = 2000): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let again = false
  let stopped = false
  const run = async () => {
    if (stopped) return
    if (running) { again = true; return }
    running = true
    setSyncStatus('syncing')
    try { setSyncStatus(await syncOnce(store, userId, remote, states)) }
    catch (e) {
      console.warn('sync failed', e)
      setSyncStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error')
    } finally {
      running = false
      if (again) { again = false; schedule() }
    }
  }
  const schedule = (ms = delayMs) => { clearTimeout(timer); timer = setTimeout(() => void run(), ms) }
  const unsubscribe = store.subscribe(() => schedule())
  const wake = () => { if (document.visibilityState === 'visible') schedule(200) }
  window.addEventListener('online', wake)
  window.addEventListener('focus', wake)
  document.addEventListener('visibilitychange', wake)
  schedule(200)
  return () => {
    stopped = true
    clearTimeout(timer)
    unsubscribe()
    window.removeEventListener('online', wake)
    window.removeEventListener('focus', wake)
    document.removeEventListener('visibilitychange', wake)
    setSyncStatus('idle')
  }
}
