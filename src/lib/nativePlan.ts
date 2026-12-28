import { dueNotifications, timerPayload, type Payload, type PushPrefs } from '../../supabase/functions/_shared/due'
import { addDays, dow, toKey } from '../domain/dates'

export interface Planned extends Payload { at: number }

/** Two weeks ahead, so reminders keep coming when the app is not opened. */
export const DAYS_AHEAD = 14
const MAX_PLANNED = 400

/** Every notification the phone should hold, by the same rules the web sender uses. */
export function planReminders(prefs: PushPrefs, nowMs: number, timer?: { endsAt: number; label?: string }): Planned[] {
  const out: Planned[] = []
  const today = toKey(new Date(nowMs))
  const times = [...new Set([...prefs.habits.map((h) => h.time), prefs.summaryTime, prefs.recapTime])].sort()
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(today, i)
    const [y, mo, d] = date.split('-').map(Number)
    for (const hhmm of times) {
      const [h, mi] = hhmm.split(':').map(Number)
      const at = new Date(y, mo - 1, d, h, mi).getTime()
      if (!(at > nowMs)) continue
      for (const p of dueNotifications(prefs, { date, dow: dow(date), hhmm })) out.push({ ...p, at })
    }
  }
  if (timer && timer.endsAt > nowMs) out.push({ ...timerPayload(timer.label ?? null), at: timer.endsAt })
  return out.sort((a, b) => a.at - b.at).slice(0, MAX_PLANNED)
}
