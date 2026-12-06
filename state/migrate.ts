import { isKey } from '../domain/dates'
import { emptyData, defaultSettings, type Data, type DateKey, type Habit, type Log, type TimeOfDay } from '../domain/types'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

const timeOfDay = (v: unknown): TimeOfDay => {
  const s = String(v ?? '').toLowerCase()
  return /morn/.test(s) ? 'morning' : /after/.test(s) ? 'afternoon' : /even|night/.test(s) ? 'evening' : 'anytime'
}

/**
 * Converts the pre-redesign localStorage state ("telos.v1") into the v2 data model.
 * Pure and defensive: unknown or damaged input yields as much data as can be recovered, never a throw.
 * Habits without a creation date get their earliest log date, or today when they have no logs.
 */
export function migrateLegacy(raw: unknown, today: DateKey): Data {
  const out = emptyData()
  const o: Obj = isObj(raw) ? raw : {}
  const legacyLogs: Obj = isObj(o.logs) ? o.logs : {}
  const habits = Array.isArray(o.habits) ? o.habits : []

  habits.forEach((h, i) => {
    if (!isObj(h) || typeof h.name !== 'string') return
    const id = String(h.id ?? `legacy-${i}`)
    const goal = Math.max(1, Math.floor(Number(h.goal) || 1))
    const logsFor: Obj = isObj(legacyLogs[id]) ? (legacyLogs[id] as Obj) : {}
    const keys = Object.keys(logsFor).filter(isKey).sort()
    const days = Array.isArray(h.days) ? h.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : []
    const habit: Habit = {
      id, name: h.name, type: goal > 1 ? 'count' : 'done',
      days: days.length ? days : [0, 1, 2, 3, 4, 5, 6], daysMode: 'set',
      goal, minutes: 10, items: [], timeOfDay: timeOfDay(h.tod),
      reminder: typeof h.remind === 'string' && h.remind ? h.remind : undefined,
      icon: 'sun', hue: 200,
      createdAt: isKey(h.createdAt) ? h.createdAt : keys[0] ?? today,
      archivedAt: h.archived ? today : undefined,
      endsAt: isKey(h.end) ? h.end : undefined,
      allowedMisses: 0, trackStreak: true, order: i,
    }
    out.habits.push(habit)
    for (const date of keys) {
      const value = Number(logsFor[date]) || 0
      const log: Log = { habitId: id, date, done: value >= goal }
      if (goal > 1) log.value = value
      out.logs.push(log)
    }
  })

  if (isObj(o.shields)) {
    for (const [habitId, days] of Object.entries(o.shields)) {
      if (!isObj(days)) continue
      for (const [date, on] of Object.entries(days)) if (on && isKey(date)) out.shields.push({ habitId, date })
    }
  }
  if (isObj(o.notes)) {
    for (const [date, text] of Object.entries(o.notes)) if (isKey(date) && typeof text === 'string' && text) out.notes.push({ date, text })
  }

  const s = defaultSettings()
  if (typeof o.name === 'string') s.name = o.name
  if (o.weekStart === 0 || o.weekStart === 1) s.weekStart = o.weekStart
  if (o.theme === 'light' || o.theme === 'dark') s.theme = o.theme
  if (o.reward === 'quiet' || o.reward === 'balanced' || o.reward === 'full') s.reward = o.reward
  if (isObj(o.pause) && isKey(o.pause.from)) s.pause = { from: o.pause.from, to: isKey(o.pause.to) ? o.pause.to : undefined }
  out.settings = s
  return out
}
