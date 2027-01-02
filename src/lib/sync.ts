import Dexie from 'dexie'
import { fromItems, splitKey, stable, toItems, type Items, type Kind } from '../domain/syncRecords'
import type { Store } from '../state/store'
import type { Data, Settings } from '../domain/types'
import { combine, matchingNames } from '../domain/firstMerge'
import { toKey } from '../domain/dates'
import { mergeTemplates } from '../domain/myTemplates'
import { applyReset } from '../domain/freshStart'
import { emptyData } from '../domain/types'
import { setChooser, setConflict, setSyncStatus, type Conflict, type MergeChoice } from './syncStatus'
import { SYNC_KEY } from './account'
import { releaseBoot } from './bootScreen'

export interface Row { kind: Kind; id: string; data: unknown; edited_at: string; deleted_at: string | null; server_seq?: number }
export type AccountState = 'ok' | 'gone' | 'ended'
export interface Remote {
  /** Whether the account and this sign-in still exist. */
  check?(): Promise<AccountState>
  /** Rows that arrived after `cursor`, oldest first. */
  pull(cursor: number): Promise<Row[]>
  push(rows: Row[]): Promise<void>
  /** When the account last had a Fresh start, or null. */
  resetAt?(): Promise<string | null>
  /** Clears the account's history. Returns when. */
  freshStart?(): Promise<string>
}
/** What the server is known to hold (`h`), and when a change not yet sent was made (`at`). */
interface Entry { h: string; at?: string; del?: boolean }
export interface SyncState { userId: string; cursor: number; items: Record<string, Entry>; /** The last Fresh start this device has applied. */ resetAt?: string }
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

function describeConflict(phone: Data, account: Data): Conflict {
  const count = (d: Data) => ({ habits: d.habits.length, days: new Set(d.logs.map((l) => l.date)).size })
  return { phone: count(phone), account: count(account), matches: matchingNames(phone.habits, account.habits), accountData: account }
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

let queue: Promise<unknown> = Promise.resolve()
/** One sync (or Fresh start) at a time: they share the saved sync state. */
export function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job)
  queue = result.catch(() => {})
  return result
}

/** One round: take in what other devices did, then send what this one did. */
export async function syncOnce(store: Store, userId: string, remote: Remote, states: StateStore, now = () => new Date().toISOString(), options: { choice?: MergeChoice; onConflict?: (c: Conflict) => void } = {}): Promise<SyncResult> {
  let state = await states.load()
  if (state && state.userId !== userId) state = undefined
  const first = !state
  state ??= { userId, cursor: 0, items: {} }
  // Changes are stamped and saved before any network call, so one made offline keeps the time it was made.
  if (!first) {
    markChanges(state, toItems(store.getSnapshot().data), now())
    await states.save(state)
  }

  const pulled = await pullAll(remote, state.cursor)
  // Read after the pull: a reset that lands in between is simply handled with its rows next round.
  const resetAt = (await remote.resetAt?.()) ?? undefined
  if (!first && !(await states.load())) return 'synced' // erased while we were waiting: start over next round
  // No awaits between reading the app's data and writing the merge back, so a tap in between cannot be lost.
  const data = store.getSnapshot().data
  let items = toItems(data)
  let changed = false
  if (first) {
    const cloudHasData = pulled.rows.some((r) => !r.deleted_at && r.kind !== 'settings')
    const phoneHasData = hasContent(items.keys())
    if (cloudHasData && phoneHasData) {
      const cloud: Items = new Map()
      const deleted = new Set<string>()
      const editedAt = new Map<string, number>()
      for (const row of pulled.rows) {
        const key = `${row.kind}/${row.id}`
        editedAt.set(key, Date.parse(row.edited_at))
        if (row.deleted_at) deleted.add(key)
        else cloud.set(key, row.data)
      }
      const { choice } = options
      if (!choice) { // never merged silently: the person chooses
        options.onConflict?.(describeConflict(data, fromItems(cloud, { ...emptyData(), settings: data.settings })))
        return 'needs-choice'
      }
      const stamp = now()
      if (choice === 'combine') items = combine(items, cloud, deleted, toKey(new Date(stamp)))
      else if (choice === 'account') items = new Map([['settings/settings', items.get('settings/settings')], ...cloud])
      changed = choice !== 'phone'
      for (const [key, value] of cloud) state.items[key] = { h: stable(value) }
      markChanges(state, items, stamp)
      // The server keeps the newest edit, so ours must be newer even if another device's clock runs ahead.
      for (const [key, e] of Object.entries(state.items)) {
        const theirs = editedAt.get(key)
        if (e.at && theirs !== undefined && theirs >= Date.parse(e.at)) e.at = new Date(theirs + 1).toISOString()
      }
    } else if (cloudHasData) for (const [key, value] of items) state.items[key] = { h: stable(value) } // empty phone: the account wins
    else markChanges(state, items, now())
  } else markChanges(state, items, now())

  for (const row of pulled.rows) {
    const key = `${row.kind}/${row.id}`
    const mine = state.items[key]
    // Saved templates are joined one by one, so one device's settings never wipe another's sets.
    if (row.kind === 'settings' && !row.deleted_at && items.has(key)) {
      const here = items.get(key) as Settings
      const there = row.data as Settings
      const templates = mergeTemplates(here.templates, there.templates)
      if (templates.length) {
        const ours = !!mine?.at && Date.parse(mine.at) > Date.parse(row.edited_at)
        const merged = { ...(ours ? here : there), templates }
        const h = stable(merged)
        if (stable(here) !== h) { items.set(key, merged); changed = true }
        // Send it back if the server's copy lacks something, stamped newer than that copy.
        state.items[key] = h === stable(there) ? { h } : { h, at: ours ? mine.at : new Date(Math.max(Date.parse(now()), Date.parse(row.edited_at) + 1)).toISOString() }
        continue
      }
    }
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
  const reset = !first && resetAt && resetAt !== state.resetAt ? Date.parse(resetAt) : undefined
  if (reset !== undefined) {
    const live = new Map(pulled.rows.filter((r) => !r.deleted_at).map((r) => [`${r.kind}/${r.id}`, { data: r.data, editedAt: Date.parse(r.edited_at) }]))
    applyReset(items, state.items, { at: reset, date: toKey(new Date(reset)), live })
    markChanges(state, items, now())
    // What the reset changes here must be newer than the server's copy, whatever this phone's clock says.
    for (const [key, e] of Object.entries(state.items)) {
      const theirs = live.get(key)?.editedAt
      if (e.at && theirs !== undefined && theirs >= Date.parse(e.at)) e.at = new Date(theirs + 1).toISOString()
    }
    changed = true
  }
  state.resetAt = resetAt
  if (changed) await store.applySynced(fromItems(items, data), reset)
  // Saved before it is marked valid, so a failure below can never bring back a record from before an erase.
  await states.save(state)
  if (first) states.begin()

  const pending = Object.entries(state.items).filter(([, e]) => e.at)
  for (let i = 0; i < pending.length; i += 200) {
    const batch = pending.slice(i, i + 200)
    await remote.push(batch.map(([key, e]) => ({ ...splitKey(key), data: e.del ? (splitKey(key).kind === 'task' ? { deleted: true } : {}) : JSON.parse(e.h), edited_at: e.at!, deleted_at: e.del ? e.at! : null })))
    for (const [key, e] of batch) { if (e.del) delete state.items[key]; else delete e.at }
    await states.save(state)
  }
  await states.save(state)
  return 'synced'
}

/** Keeps syncing while signed in: after changes, on return to the app and when the network comes back. */
export function startSync(store: Store, userId: string, remote: Remote, states: StateStore = dexieState(), delayMs = 2000, onSignedOut: (why: 'gone' | 'ended') => void = () => {}): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let again = false
  let stopped = false
  let choice: MergeChoice | undefined
  const run = async () => {
    if (stopped) return
    if (running) { again = true; return }
    running = true
    setSyncStatus('syncing')
    try {
      const result = await exclusive(async () => {
        if (stopped) return undefined
        // Asked before anything is read or sent: a deleted account gets nothing from this device.
        const who = (await remote.check?.()) ?? 'ok'
        if (who !== 'ok') { stopped = true; onSignedOut(who); return undefined }
        return syncOnce(store, userId, remote, states, undefined, { choice, onConflict: (c) => { if (!stopped) setConflict(c) } })
      })
      if (!result) return
      if (result === 'synced') { choice = undefined; setConflict(null) }
      setSyncStatus(result)
    }
    catch (e) {
      console.warn('sync failed', e)
      setSyncStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error')
    } finally {
      running = false
      releaseBoot('signin')
      if (again) { again = false; schedule() }
    }
  }
  const schedule = (ms = delayMs) => { clearTimeout(timer); timer = setTimeout(() => void run(), ms) }
  setChooser((c) => { choice = c; schedule(0) })
  const unsubscribe = store.subscribe(() => schedule())
  // Leaving the app runs at once, so the last changes are stamped before the phone can close it.
  const wake = () => schedule(document.visibilityState === 'visible' ? 200 : 0)
  window.addEventListener('online', wake)
  window.addEventListener('focus', wake)
  document.addEventListener('visibilitychange', wake)
  schedule(0)
  return () => {
    stopped = true
    clearTimeout(timer)
    unsubscribe()
    setChooser(undefined)
    setConflict(null)
    window.removeEventListener('online', wake)
    window.removeEventListener('focus', wake)
    document.removeEventListener('visibilitychange', wake)
    setSyncStatus('idle')
  }
}
