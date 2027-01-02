import { z } from 'zod'
import { migrateLegacy } from './migrate'
import type { Data, DateKey } from '../domain/types'

const key = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const item = z.object({ id: z.string(), name: z.string(), days: z.union([z.literal('all'), z.array(z.number().int().min(0).max(6))]), createdAt: key, archivedAt: key.optional(), scheduleHistory: z.array(z.object({ from: key, until: key, days: z.union([z.literal('all'), z.array(z.number().int().min(0).max(6))]) })).optional(), scheduleUpdatedAt: key.optional(), order: z.number() })
const habit = z.object({
  id: z.string(), name: z.string(), type: z.enum(['done', 'count', 'timer', 'checklist']),
  days: z.array(z.number().int().min(0).max(6)), daysMode: z.enum(['set', 'derived']),
  weeklyTarget: z.number().int().min(1).max(7).optional(), goal: z.number(), minutes: z.number(), timerMode: z.enum(['countdown', 'stopwatch']).optional(), items: z.array(item),
  timeOfDay: z.enum(['morning', 'afternoon', 'evening', 'anytime']), reminder: z.string().optional(),
  icon: z.string(), hue: z.number(), createdAt: key, archivedAt: key.optional(), endsAt: key.optional(),
  allowedMisses: z.union([z.literal(0), z.literal(1), z.literal(2)]), trackStreak: z.boolean(),
  seasonId: z.string().optional(), intention: z.string().optional(), cue: z.string().optional(),
  archiveAtSeasonEnd: z.boolean().optional(), seasonAutoArchive: z.object({ seasonId: z.string(), date: key }).optional(),
  pauses: z.array(z.object({ from: key, to: key.optional() })).optional(), order: z.number(),
  ritual: z.enum(['confessions', 'gratitude']).optional(),
})
const log = z.object({ habitId: z.string(), date: key, done: z.boolean(), value: z.number().optional(), seconds: z.number().optional(), skipped: z.boolean().optional(), items: z.array(z.string()).optional(), snoozedTo: z.number().int().min(0).max(23).optional() })
const settings = z.object({
  name: z.string(), weekStart: z.union([z.literal(0), z.literal(1)]), theme: z.enum(['device', 'light', 'dark', 'auto']),
  reward: z.enum(['quiet', 'balanced', 'full']), addSide: z.enum(['left', 'right']), haptics: z.boolean(), sound: z.boolean(),
  pause: z.object({ from: key, to: key.optional() }).optional(),
  // Added in v5. Defaults fill them in when an older backup is restored.
  remindersOn: z.boolean().default(false), summaryTime: clock.default('20:00'), quiet: z.object({ from: clock, to: clock }).optional(),
  recapDay: z.number().int().min(0).max(6).default(0), recapTime: clock.default('18:00'),
  timerAlert: z.boolean().default(false), hideNames: z.boolean().default(false), lastBackupAt: z.string().optional(),
  // Added in v6.
  onboarded: z.boolean().optional(), intention: z.string().max(200).optional(),
  templates: z.array(z.object({ id: z.string(), name: z.string(), group: z.string(), at: z.number().optional(), gone: z.boolean().optional(), habits: z.array(z.object({ name: z.string(), type: z.enum(['done', 'count', 'timer', 'checklist']), on: z.boolean(), days: z.array(z.number().int().min(0).max(6)), goal: z.number().optional(), minutes: z.number().optional(), items: z.array(z.string()).optional(), ritual: z.enum(['confessions', 'gratitude']).optional(), time: z.enum(['morning', 'afternoon', 'evening', 'anytime']).optional() })) })).optional(),
  // Added in Pass 9 as an optional field, so the backup version stays 6.
  rewards: z.object({ badgesSeen: z.array(z.string()), levelSeen: z.number().int().min(0).max(10000) }).optional(),
  // Added with Fresh start. Optional, so the backup version stays 7.
  historyFrom: key.optional(),
  faithQuotes: z.boolean().optional(),
  plan: z.array(z.object({ id: z.string(), date: key, title: z.string(), time: clock.optional(), done: z.boolean().optional() })).optional(),
  christian: z.boolean().optional(), confessionsHidden: z.array(z.string()).optional(), confessionsOwn: z.array(z.object({ id: z.string(), text: z.string() })).optional(),
})
const habitNote = z.object({ id: z.string(), habitId: z.string(), date: key, text: z.string(), createdAt: z.string(), updatedAt: z.string(), deletedAt: z.string().nullable().optional() })
// Text is capped like the app caps it. promptId is a plain string, so a prompt added by a newer app still restores.
const reflection = z.object({ id: z.string(), date: key, promptId: z.string().min(1), chips: z.array(z.string()).max(12), text: z.string().max(500), createdAt: z.string(), updatedAt: z.string(), deletedAt: z.string().nullable().optional() })
const season = z.object({ id: z.string(), name: z.string(), startsAt: key, endsAt: key, intention: z.string().optional(), habitIds: z.array(z.string()), closeoutSeenAt: key.optional(), endedAt: key.optional(), theme: z.enum(['ramadan', 'advent', 'lent', 'fresh']).optional() })
const challenge = z.object({
  id: z.string(), name: z.string(), length: z.union([z.literal(7), z.literal(30), z.literal(66)]), habitIds: z.array(z.string()), startsAt: key,
  intention: z.string().optional(),
  endedAt: key.optional(), endReason: z.enum(['missed', 'habits-removed', 'stopped']).optional(),
  completedAt: key.optional(), closeoutSeenAt: key.optional(),
}).refine((c) => (c.endedAt === undefined) === (c.endReason === undefined) && !(c.endedAt !== undefined && c.completedAt !== undefined))
const data = z.object({
  habits: z.array(habit), logs: z.array(log), notes: z.array(z.object({ date: key, text: z.string() })),
  habitNotes: z.array(habitNote).default([]),
  reflections: z.array(reflection).default([]),
  tasks: z.array(z.object({
    id: z.string().min(1).max(200), title: z.string().max(80), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    level: z.enum(['normal', 'important', 'urgent']), repeat: z.enum(['none', 'weekly', 'monthly', 'yearly']), day: z.number().int().min(1).max(31), note: z.string().max(500).optional(), done: z.boolean().optional(),
  })).optional(),
  seasons: z.array(season),
  shields: z.array(z.object({ habitId: z.string(), date: key })), settings,
})
const envelopeV3 = z.object({ app: z.literal('telos'), version: z.literal(3), exportedAt: z.string(), data })
const envelopeFor = <V extends 4 | 5 | 6 | 7>(version: V) => z.object({ app: z.literal('telos'), version: z.literal(version), exportedAt: z.string(), data: data.extend({ challenges: z.array(challenge) }) })
const envelopeV4 = envelopeFor(4)
const envelopeV5 = envelopeFor(5)
const envelopeV6 = envelopeFor(6)
const envelopeV7 = envelopeFor(7)
const envelopeV2 = z.object({ app: z.literal('telos'), version: z.literal(2), exportedAt: z.string(), data: data.omit({ habitNotes: true, reflections: true }).extend({ habitNotes: z.array(habitNote).optional() }) })

export const BACKUP_VERSION = 7
export const NOT_A_BACKUP = "That file isn't a Telos backup"

export class BackupError extends Error {
  constructor(message = NOT_A_BACKUP) { super(message); this.name = 'BackupError' }
}

export const exportBackup = (d: Data, now = new Date()) => ({ app: 'telos' as const, version: BACKUP_VERSION, exportedAt: now.toISOString(), data: d })
export const serializeBackup = (d: Data, now?: Date) => JSON.stringify(exportBackup(d, now), null, 2)

/**
 * A challenge must have habits and a unique id, and at most one may be open. An open challenge must point at habits that
 * exist. A finished one may name habits that were deleted later: its result is stored, so it stays as it is.
 * Mirrors the store's invariants.
 */
function challengesConsistent(d: Data): boolean {
  const habitIds = new Set(d.habits.map((h) => h.id))
  const ids = new Set(d.challenges.map((c) => c.id))
  const open = d.challenges.filter((c) => !c.endedAt && !c.completedAt)
  return ids.size === d.challenges.length && open.length <= 1 && d.challenges.every((c) => c.habitIds.length > 0 && new Set(c.habitIds).size === c.habitIds.length && (!!c.endedAt || !!c.completedAt || c.habitIds.every((id) => habitIds.has(id))))
}

/** A file from before v6 belongs to someone who already uses Telos, so restoring it never sends them through setup. */
const asOnboarded = (d: Data): Data => ({ ...d, settings: { ...d.settings, onboarded: true } })

/** Validates a backup file. Accepts v7, v6, v5, v4, v3, v2 and pre-redesign v1 state. Throws BackupError, changes nothing. */
export function parseBackup(text: string, today: DateKey): Data {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new BackupError() }
  if (typeof raw !== 'object' || raw === null) throw new BackupError()
  const o = raw as Record<string, unknown>
  if (o.app === 'telos' && (o.version === 4 || o.version === 5 || o.version === 6 || o.version === 7)) {
    const r = (o.version === 7 ? envelopeV7 : o.version === 6 ? envelopeV6 : o.version === 5 ? envelopeV5 : envelopeV4).safeParse(raw)
    if (!r.success) throw new BackupError()
    const d = r.data.data as Data
    if (!challengesConsistent(d)) throw new BackupError()
    return o.version >= 6 ? d : asOnboarded(d)
  }
  if (o.app === 'telos' && o.version === 3) {
    const r = envelopeV3.safeParse(raw)
    if (!r.success) throw new BackupError()
    return asOnboarded({ ...r.data.data, reflections: [], challenges: [] } as Data)
  }
  if (o.app === 'telos' && o.version === 2) {
    const r = envelopeV2.safeParse(raw)
    if (!r.success) throw new BackupError()
    return asOnboarded({ ...r.data.data, habitNotes: [], reflections: [], challenges: [] } as Data)
  }
  const legacy = Array.isArray(o.habits) ? o : typeof o.state === 'object' && o.state ? (o.state as Record<string, unknown>) : null
  if (legacy && Array.isArray(legacy.habits)) return asOnboarded(migrateLegacy(legacy, today))
  throw new BackupError()
}

export const summarize = (d: Data) => ({ habits: d.habits.length, days: new Set(d.logs.map((l) => l.date)).size })
