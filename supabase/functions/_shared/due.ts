// Pure scheduling rules for push reminders. No Deno or browser APIs, so Vitest tests this same file.

export interface PushPrefs {
  v: 1
  hideNames: boolean
  summaryTime: string
  quiet?: { from: string; to: string }
  recapDay: number
  recapTime: string
  /** Habits with a reminder. `days` are the weekdays (Sunday = 0) it is scheduled on, Pause already excluded. */
  habits: { id: string; name?: string; time: string; days: number[]; canDone: boolean; /** One-off tasks: send on this date only. */ date?: string }[]
  /** What the phone knew when it last synced. Only trusted when `date` is the person's local today. */
  today: { date: string; openCount: number; doneIds: string[] }
}

export interface Payload { kind: 'habit' | 'summary' | 'recap' | 'timer' | 'test'; title: string; body: string; tag: string; habitId?: string; canDone?: boolean }
export interface LocalNow { dow: number; hhmm: string; date: string }

const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** The person's weekday, clock time and date in their own time zone. */
export function localNow(tz: string, nowMs: number): LocalNow {
  let zone = tz
  try { new Intl.DateTimeFormat('en-GB', { timeZone: zone }) } catch { zone = 'UTC' }
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(nowMs))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const hour = get('hour') === '24' ? '00' : get('hour')
  return { dow: DOWS.indexOf(get('weekday')), hhmm: `${hour}:${get('minute')}`, date: `${get('year')}-${get('month')}-${get('day')}` }
}

export function isQuiet(time: string, quiet?: { from: string; to: string }): boolean {
  if (!quiet || quiet.from === quiet.to) return false
  return quiet.from < quiet.to ? time >= quiet.from && time < quiet.to : time >= quiet.from || time < quiet.to
}

/** Everything that should be sent to this person in this minute. Quiet hours silence all of it. */
export function dueNotifications(prefs: PushPrefs, now: LocalNow): Payload[] {
  if (isQuiet(now.hhmm, prefs.quiet)) return []
  const out: Payload[] = []
  const fresh = prefs.today?.date === now.date
  for (const h of prefs.habits ?? []) {
    if (h.time !== now.hhmm || !h.days.includes(now.dow) || (h.date && h.date !== now.date)) continue
    if (fresh && prefs.today.doneIds.includes(h.id)) continue
    const named = !prefs.hideNames && !!h.name
    out.push({ kind: 'habit', tag: `habit-${h.id}`, habitId: h.id, canDone: h.canDone,
      title: named ? h.name! : 'A habit is due', body: named ? 'Time for this one.' : 'Open Telos to check it off.' })
  }
  if (prefs.summaryTime === now.hhmm && !(fresh && prefs.today.openCount === 0)) {
    const n = prefs.today?.openCount ?? 0
    out.push({ kind: 'summary', tag: 'summary', title: 'Your day so far',
      body: fresh ? `${n} still open today. A calm moment to look them over.` : 'A calm moment to look over your day.' })
  }
  if (prefs.recapDay === now.dow && prefs.recapTime === now.hhmm) {
    out.push({ kind: 'recap', tag: 'recap', title: 'Your week', body: 'Your weekly recap is ready.' })
  }
  return out
}

/** Longest stretch one run will look back over, so a long outage never replays old reminders. */
export const MAX_CATCHUP_MINUTES = 10

/**
 * Everything that fell due in the minutes after `fromMs` up to and including `toMs`.
 * Walks minute by minute so a late or skipped cron tick still delivers the reminder, once.
 * The caller stores `toMs` as the next run's `fromMs`, which is what stops repeats.
 */
export function dueInWindow(prefs: PushPrefs, tz: string, fromMs: number, toMs: number): Payload[] {
  const first = Math.max(fromMs, toMs - MAX_CATCHUP_MINUTES * 60_000)
  const out: Payload[] = []
  const seen = new Set<string>()
  for (let tick = (Math.floor(first / 60_000) + 1) * 60_000; tick <= toMs; tick += 60_000) {
    for (const p of dueNotifications(prefs, localNow(tz, tick))) {
      const key = `${p.tag}@${tick}`
      if (!seen.has(key)) { seen.add(key); out.push(p) }
    }
  }
  return out
}

export const timerPayload = (label: string | null): Payload =>
  ({ kind: 'timer', tag: 'timer', title: 'Timer finished', body: label ? `${label} is done.` : 'Your timer has ended.' })

export const testPayload = (): Payload =>
  ({ kind: 'test', tag: 'test', title: 'Telos test', body: 'Notifications are working on this phone.' })
