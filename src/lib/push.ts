import { reminders } from '../domain/taskSchedule'
import { isNative } from './native'
import { addDays, dow, toKey } from '../domain/dates'
import { isScheduled } from '../domain/schedule'
import { buildDay, makeCtx, timerSeconds } from '../domain/today'
import type { Data, TimerState } from '../domain/types'
import { readAccount } from './account'
import type { PushPrefs } from '../../supabase/functions/_shared/due'

export const pushConfig = () => ({
  url: (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, ''),
  anon: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  vapid: isNative() ? '' : import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '',
})

export interface PushSnapshot { prefs: PushPrefs; timerEndsAt?: number; timerLabel?: string }

/**
 * What the sender needs to know, and nothing more. Habit names are left out when "Hide habit names" is on,
 * so the server never holds them. Logs, notes, streaks and backups are never part of it.
 */
export function buildPushSnapshot(data: Data, timer: TimerState | null, nowMs: number): PushSnapshot {
  const s = data.settings
  const today = toKey(new Date(nowMs))
  const ctx = makeCtx(data)
  const habits = data.habits.filter((h) => !h.archivedAt && h.reminder).map((h) => {
    const days = new Set<number>()
    for (let i = 0; i < 7; i++) { const k = addDays(today, i); if (isScheduled(h, k, ctx)) days.add(dow(k)) }
    return { id: h.id, ...(s.hideNames ? {} : { name: h.name }), time: h.reminder!, days: [...days].sort(), canDone: h.type === 'done' }
  })
  const tasks = (data.tasks ?? []).flatMap((t) => reminders(t, s.taskTime).filter((at) => at.getTime() > nowMs).map((at, i) => {
    const date = toKey(at)
    const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}` as const
    return { id: `task-${t.id}-${i}`, ...(s.hideNames ? {} : { name: t.title }), time, days: [dow(date)], date, canDone: false }
  }))
  // Soonest first, and capped: a year of tasks must not crowd the snapshot.
  tasks.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).splice(40)
  const day = buildDay(data, today, today, ctx)
  const prefs: PushPrefs = {
    v: 1, hideNames: s.hideNames, summaryTime: s.summaryTime, ...(s.quiet ? { quiet: s.quiet } : {}), recapDay: s.recapDay, recapTime: s.recapTime, habits: [...habits, ...tasks],
    today: { date: today, openCount: day.rows.filter((r) => r.state === 'open').length, doneIds: day.rows.filter((r) => r.state === 'done').map((r) => r.habit.id) },
  }
  const out: PushSnapshot = { prefs }
  const h = timer && s.timerAlert ? data.habits.find((x) => x.id === timer.habitId) : undefined
  if (h && timer) {
    const remaining = Math.max(0, h.minutes * 60 - timerSeconds(ctx.log(h.id, timer.date), timer, h.id, timer.date, nowMs))
    out.timerEndsAt = Math.round((nowMs + remaining * 1000) / 5000) * 5000
    if (!s.hideNames) out.timerLabel = h.name
  }
  return out
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const raw = atob((base64Url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

function sameKey(current: ArrayBuffer | null | undefined, wanted: Uint8Array): boolean {
  if (!current) return true // some browsers do not expose the key; nothing to compare
  const a = new Uint8Array(current)
  return a.length === wanted.length && a.every((v, i) => v === wanted[i])
}

/**
 * Register the worker and return this phone's push subscription, creating it if needed. Null when anything is missing.
 * A subscription made with a different public key (an old setup, or a changed key) is silently refused by the push
 * service, so it is replaced rather than reused.
 */
export async function ensureSubscription(vapid = pushConfig().vapid): Promise<PushSubscription | null> {
  if (!vapid || typeof navigator === 'undefined' || !('serviceWorker' in navigator) || typeof PushManager === 'undefined') return null
  const reg = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const wanted = keyBytes(vapid)
  const existing = await reg.pushManager.getSubscription()
  if (existing) {
    if (sameKey(existing.options?.applicationServerKey, wanted)) return existing
    try { await existing.unsubscribe() } catch { /* a fresh subscribe below will still be tried */ }
  }
  try {
    return await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted })
  } catch {
    return null
  }
}

export interface PostResult { ok: boolean; status: number; error?: string; code?: string | null }

/** The signed-in person's token. Null when signed out, undefined when signed in but no token can be had right now. */
async function sessionToken(): Promise<string | null | undefined> {
  if (!readAccount()) return null
  try { return (await (await import('./authClient')).accessToken()) ?? undefined } catch { return undefined }
}

/** Like postToServer, but says what went wrong. The server answers with a short error word and, for database trouble, a code. */
export async function postToServerDetailed(body: Record<string, unknown>, cfg = pushConfig(), fetcher: typeof fetch = fetch, tokenFor: () => Promise<string | null | undefined> = sessionToken): Promise<PostResult> {
  if (!cfg.url || !cfg.anon) return { ok: false, status: 0, error: 'not_configured' }
  // Only saving a schedule says whose phone this is. Sent without the token it would unlink the phone, so wait instead.
  const token = body.subscription ? await tokenFor() : null
  if (token === undefined) return { ok: false, status: 0, error: 'session' }
  try {
    const res = await fetcher(`${cfg.url}/functions/v1/push-sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.anon, Authorization: `Bearer ${token ?? cfg.anon}` }, body: JSON.stringify(body),
    })
    if (res.ok) return { ok: true, status: res.status }
    let detail: { error?: string; code?: string | null } = {}
    try { detail = await res.json() } catch { /* not JSON: a gateway or JWT rejection */ }
    return { ok: false, status: res.status, error: detail.error ?? (res.status === 401 ? 'unauthorized' : 'server'), code: detail.code ?? null }
  } catch {
    return { ok: false, status: 0, error: 'network' }
  }
}

export async function postToServer(body: Record<string, unknown>, cfg = pushConfig(), fetcher: typeof fetch = fetch): Promise<boolean> {
  return (await postToServerDetailed(body, cfg, fetcher)).ok
}
