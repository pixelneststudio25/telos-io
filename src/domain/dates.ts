import type { DateKey } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
export const toKey = (d: Date): DateKey => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Noon local time avoids daylight-saving edge cases. */
export const fromKey = (k: DateKey): Date => new Date(`${k}T12:00:00`)
export const addDays = (k: DateKey, n: number): DateKey => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d) }
export const dow = (k: DateKey): number => fromKey(k).getDay()
export const weekStartKey = (k: DateKey, weekStart: 0 | 1 = 1): DateKey => addDays(k, -((dow(k) - weekStart + 7) % 7))
export const isKey = (v: unknown): v is DateKey => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
