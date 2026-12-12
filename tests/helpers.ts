import { dow } from '../src/domain/dates'
import type { Ctx } from '../src/domain/schedule'
import type { ChecklistItem, Habit, Log } from '../src/domain/types'

// 2026-11-30 Mon, 12-01 Tue, 12-02 Wed, 12-03 Thu, 12-04 Fri, 12-05 Sat, 12-06 Sun
export const D = { mon: '2026-11-30', tue: '2026-12-01', wed: '2026-12-02', thu: '2026-12-03', fri: '2026-12-04', sat: '2026-12-05', sun: '2026-12-06' }

export const habit = (p: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Read', type: 'done', days: [0, 1, 2, 3, 4, 5, 6], daysMode: 'set', goal: 1, minutes: 10, items: [],
  timeOfDay: 'anytime', icon: 'book', hue: 200, createdAt: '2026-11-01', allowedMisses: 0, trackStreak: true, order: 0, ...p,
})
export const item = (id: string, days: ChecklistItem['days'] = 'all', p: Partial<ChecklistItem> = {}): ChecklistItem =>
  ({ id, name: id, days, createdAt: '2026-11-01', order: 0, ...p })

export const ctx = (logs: Log[] = [], opts: { shields?: string[]; paused?: (k: string) => boolean } = {}): Ctx => ({
  log: (id, k) => logs.find((l) => l.habitId === id && l.date === k),
  shielded: (id, k) => !!opts.shields?.includes(`${id}|${k}`),
  paused: opts.paused ?? (() => false),
})
export const doneOn = (...keys: string[]): Log[] => keys.map((date) => ({ habitId: 'h1', date, done: true }))
export { dow }

// ---- Pass 6 shared seeding helpers (Seasons and Challenges tests reuse these) ----
import { addDays } from '../src/domain/dates'
import { emptyData, type Challenge, type Data, type Season } from '../src/domain/types'

/** Full Data with sensible defaults. Pass a habit list, logs, and any overrides. */
export const dataWith = (p: Partial<Data> = {}): Data => ({ ...emptyData(), ...p, settings: { ...emptyData().settings, ...(p.settings ?? {}) } })
export const season = (p: Partial<Season> = {}): Season => ({ id: 's1', name: 'Spring', startsAt: '2026-11-01', endsAt: '2026-12-31', habitIds: [], ...p })
/** Done logs for any habit id on the given dates. */
export const doneLogs = (habitId: string, ...keys: string[]): Log[] => keys.map((date) => ({ habitId, date, done: true }))
export const skipLogs = (habitId: string, ...keys: string[]): Log[] => keys.map((date) => ({ habitId, date, done: false, skipped: true }))
/** Every date from `from` to `to` inclusive. */
export const span = (from: string, to: string): string[] => { const out: string[] = []; for (let k = from; k <= to; k = addDays(k, 1)) out.push(k); return out }
export const challenge = (p: Partial<Challenge> = {}): Challenge => ({ id: 'c1', name: 'Thirty days', length: 30, habitIds: ['h1'], startsAt: '2026-11-01', ...p })

/**
 * Where to put a spy so it affects `localStorage` on every Node version. With jsdom's own storage the methods live on
 * the prototype; with the in-memory shim from tests/setup.ts (used when Node's built-in storage is unusable, as on
 * Vercel) they are own properties, and a spy on `Storage.prototype` would never be reached.
 */
export const storageSpyTarget = (): Storage => {
  const s = localStorage as object
  return (Object.prototype.hasOwnProperty.call(s, 'getItem') ? s : Object.getPrototypeOf(s)) as Storage
}
