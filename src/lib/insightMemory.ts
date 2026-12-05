import { isKey } from '../domain/dates'
import type { Insight, LastShown } from '../domain/insights'

const KEY = 'telos.insight.last'
const IDS = ['near-record', 'best-weekday', 'improving', 'slipping', 'perfect-week']

/** The last insight shown. A per-device convenience, not user data: it is not in backups and losing it only means one repeat. */
export function readLastShown(): LastShown | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as LastShown
    const i: Insight | undefined = v?.insight
    if (!v || !isKey(v.date) || !i || !IDS.includes(i.id) || (i.tone !== 'positive' && i.tone !== 'negative')) return null
    return v
  } catch { return null }
}

export function writeLastShown(v: LastShown): void {
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* storage can be unavailable; the pick stays deterministic */ }
}
