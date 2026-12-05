import { addDays, dow, toKey } from '../domain/dates'
import { isScheduled } from '../domain/schedule'
import { buildDay, makeCtx, timerSeconds } from '../domain/today'
import type { Data, TimerState } from '../domain/types'
import type { PushPrefs } from '../../supabase/functions/_shared/due'

export const pushConfig = () => ({
  url: (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, ''),
  anon: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  vapid: import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '',
})

export interface PushSnapshot { prefs: PushPrefs; timerEndsAt?: number; timerLabel?: string }

/**
 * What the sender needs to know, and nothing more. Habit names are left out when "Hide habit names" is on,
 * so the server never holds them. Logs, notes, streaks and backups never leave the phone.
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
  const day = buildDay(data, today, today, ctx)
  const prefs: PushPrefs = {
    v: 1, hideNames: s.hideNames, summaryTime: s.summaryTime, ...(s.quiet ? { quiet: s.quiet } : {}), recapDay: s.recapDay, recapTime: s.recapTime, habits,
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

/** Register the worker and return this phone's push subscription, creating it if needed. Null when anything is missing. */
export async function ensureSubscription(vapid = pushConfig().vapid): Promise<PushSubscription | null> {
  if (!vapid || typeof navigator === 'undefined' || !('serviceWorker' in navigator) || typeof PushManager === 'undefined') return null
  const reg = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing) return existing
  try {
    return await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapid) })
  } catch {
    return null
  }
}

export async function postToServer(body: Record<string, unknown>, cfg = pushConfig(), fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!cfg.url || !cfg.anon) return false
  try {
    const res = await fetcher(`${cfg.url}/functions/v1/push-sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.anon, Authorization: `Bearer ${cfg.anon}` }, body: JSON.stringify(body),
    })
    return res.ok
  } catch {
    return false
  }
}
