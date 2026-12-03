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
