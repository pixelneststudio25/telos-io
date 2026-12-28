import { isNative } from './native'
import { permissionState, type Permission } from './reminders'
import { buildPushSnapshot, ensureSubscription, postToServerDetailed } from './push'
import { recordSync } from './pushDiagnostics'
import { playSound } from './sound'
import { haptic } from './haptics'
import { toKey } from '../domain/dates'
import { makeCtx } from '../domain/today'
import { isDone } from '../domain/schedule'
import { readAccount, subscribeAccount } from './account'
import type { Store } from '../state/store'

export interface SyncDeps {
  permission: () => Permission
  subscribe: () => Promise<PushSubscription | null>
  post: (body: Record<string, unknown>) => Promise<boolean>
  now: () => number
}
const realDeps: SyncDeps = { permission: permissionState, subscribe: () => ensureSubscription(), post: async (b) => { const r = await postToServerDetailed(b); recordSync(r); return r.ok }, now: () => Date.now() }

/**
 * Keeps the server's copy of the reminder schedule in step with the phone. Reminders on and allowed: send the schedule.
 * Reminders off: tell the server to forget this phone. Failures are silent and retried on the next change.
 * Returns a stop function.
 */
export function startPushSync(store: Store, deps: SyncDeps = realDeps, delayMs = 1500): () => void {
  // The Android app sets its own alarms instead of asking the server to push.
  if (isNative()) {
    let stop: (() => void) | undefined
    let stopped = false
    void import('./nativeReminders').then((n) => { if (!stopped) stop = n.startNativeReminders(store) })
    return () => { stopped = true; stop?.() }
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = ''
  let running = false
  let again = false

  const run = async () => {
    if (running) { again = true; return }
    running = true
    try {
      const { data, timer: t } = store.getSnapshot()
      if (deps.permission() !== 'granted') return
      const sub = await deps.subscribe()
      if (!sub) return
      const json = sub.toJSON()
      const subscription = { endpoint: sub.endpoint, keys: json.keys }
      if (!data.settings.remindersOn) {
        if (last !== 'off') { if (await deps.post({ action: 'remove', endpoint: sub.endpoint })) last = 'off' }
        return
      }
      const snap = buildPushSnapshot(data, t, deps.now())
      const body = { subscription, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', prefs: snap.prefs, timerEndsAt: snap.timerEndsAt ?? null, timerLabel: snap.timerLabel ?? null }
      const sig = JSON.stringify([body.prefs, body.timerEndsAt, body.tz, sub.endpoint, readAccount()?.id ?? null])
      if (sig !== last && (await deps.post(body))) last = sig
    } finally {
      running = false
      if (again) { again = false; schedule() }
    }
  }
  const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void run(), delayMs) }

  const unsub = store.subscribe(schedule)
  // Signing in links this phone's reminders to the account, signing out unlinks them.
  const unsubAccount = subscribeAccount(schedule)
  const onFocus = () => schedule()
  if (typeof window !== 'undefined') { window.addEventListener('focus', onFocus); window.addEventListener('online', onFocus) }
  schedule()
  return () => { unsub(); unsubAccount(); if (timer) clearTimeout(timer); if (typeof window !== 'undefined') { window.removeEventListener('focus', onFocus); window.removeEventListener('online', onFocus) } }
}

/**
 * Messages from the worker: a push that arrived while the app is open plays the in-app haptic,
 * and the "Mark done" action checks the habit off. Also handles the same action when it opened the app (?done=id).
 */
export function listenForPush(store: Store): () => void {
  const markDone = (habitId: string) => {
    const { data } = store.getSnapshot()
    const h = data.habits.find((x) => x.id === habitId && !x.archivedAt)
    const key = toKey(new Date())
    if (!h || h.type !== 'done' || isDone(h, makeCtx(data).log(h.id, key), key)) return
    store.toggleDone(h, key)
  }
  const onMessage = (e: MessageEvent) => {
    const m = e.data as { type?: string; kind?: string; habitId?: string } | undefined
    if (m?.type === 'telos-push') {
      const st = store.getSnapshot().data.settings
      haptic(st.haptics, 'success')
      if (m.kind === 'timer') playSound(st.sound, 'timer')
    }
    if (m?.type === 'telos-done' && m.habitId) markDone(m.habitId)
  }
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', onMessage)
  const id = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('done') : null
  if (id) { markDone(id); history.replaceState(history.state, '', location.pathname) }
  return () => { if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('message', onMessage) }
}
