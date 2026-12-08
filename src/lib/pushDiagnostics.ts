import { buildPushSnapshot, ensureSubscription, postToServerDetailed, pushConfig, type PostResult } from './push'
import { deliveryLive, permissionState, type Permission } from './reminders'
import type { Store } from '../state/store'

const KEY = 'telos.push.lastSync'

export interface SyncRecord { at: number; ok: boolean; error?: string; code?: string | null }

/** Remembers how the last attempt to tell the server about this phone went, so the Reminders page can show it. */
export function recordSync(r: PostResult, now = Date.now()): void {
  try { localStorage.setItem(KEY, JSON.stringify({ at: now, ok: r.ok, ...(r.ok ? {} : { error: r.error, code: r.code ?? null }) } satisfies SyncRecord)) } catch { /* private mode: diagnostics just show nothing */ }
}

export function lastSync(): SyncRecord | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SyncRecord | null
    return v && typeof v.at === 'number' ? v : null
  } catch { return null }
}

export interface PushStatus {
  permission: Permission
  configured: boolean
  /** Whether this phone holds a push subscription right now. Null when it could not be checked. */
  subscribed: boolean | null
  last: SyncRecord | null
}

export async function readPushStatus(): Promise<PushStatus> {
  let subscribed: boolean | null = null
  try {
    if ('serviceWorker' in navigator && typeof PushManager !== 'undefined') {
      const reg = await navigator.serviceWorker.getRegistration('/')
      subscribed = reg ? !!(await reg.pushManager.getSubscription()) : false
    }
  } catch { subscribed = null }
  return { permission: permissionState(), configured: deliveryLive(), subscribed, last: lastSync() }
}

export type TestFailure = 'not_configured' | 'no_permission' | 'no_subscription' | 'register_failed' | 'not_registered' | 'send_failed' | 'network'
export type TestResult = { ok: true } | { ok: false; reason: TestFailure; detail?: string }

const detailOf = (r: PostResult) => [r.status ? `HTTP ${r.status}` : '', r.error ?? '', r.code ?? ''].filter(Boolean).join(' · ')

/**
 * An end-to-end check through the real pipeline: register this phone with its current schedule,
 * then ask the server to push one notification to it.
 */
export async function sendTestNotification(store: Store, now = Date.now()): Promise<TestResult> {
  if (!deliveryLive()) return { ok: false, reason: 'not_configured' }
  if (permissionState() !== 'granted') return { ok: false, reason: 'no_permission' }
  const sub = await ensureSubscription(pushConfig().vapid).catch(() => null)
  if (!sub) return { ok: false, reason: 'no_subscription' }
  const { data, timer } = store.getSnapshot()
  const snap = buildPushSnapshot(data, timer, now)
  const registered = await postToServerDetailed({
    subscription: { endpoint: sub.endpoint, keys: sub.toJSON().keys }, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    prefs: snap.prefs, timerEndsAt: snap.timerEndsAt ?? null, timerLabel: snap.timerLabel ?? null,
  })
  recordSync(registered, now)
  if (!registered.ok) return registered.error === 'network' ? { ok: false, reason: 'network' } : { ok: false, reason: 'register_failed', detail: detailOf(registered) }
  const sent = await postToServerDetailed({ action: 'test', endpoint: sub.endpoint })
  if (sent.ok) return { ok: true }
  if (sent.error === 'network') return { ok: false, reason: 'network' }
  return { ok: false, reason: sent.error === 'not_registered' ? 'not_registered' : 'send_failed', detail: detailOf(sent) }
}

export const failureCopy: Record<TestFailure, string> = {
  not_configured: 'This build has no notification service set up, so nothing can be sent.',
  no_permission: 'Notifications are not allowed for Telos yet. Allow them above, then try again.',
  no_subscription: 'This phone could not be registered for notifications. Check the browser’s site settings for Telos.',
  register_failed: 'The notification service refused to save this phone.',
  not_registered: 'The notification service does not know this phone yet. Try again in a moment.',
  send_failed: 'The notification service could not deliver the test.',
  network: 'No connection to the notification service. Check your internet and try again.',
}
