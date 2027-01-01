import type { ScheduledTask } from '../domain/taskSchedule'
import Dexie, { type Table } from 'dexie'
import { defaultSettings, emptyData, type Challenge, type Data, type DateKey, type Habit, type Log, type Note, type HabitNote, type Reflection, type Season, type Settings, type Shield, type Tombstone } from '../domain/types'
import { migrateLegacy } from './migrate'

export const LEGACY_KEY = 'telos.v1'

export class TelosDB extends Dexie {
  habits!: Table<Habit, string>
  logs!: Table<Log, [string, string]>
  notes!: Table<Note, string>
  seasons!: Table<Season, string>
  habitNotes!: Table<HabitNote, string>
  reflections!: Table<Reflection, string>
  tasks!: Table<ScheduledTask, string>
  shields!: Table<Shield, [string, string]>
  challenges!: Table<Challenge, string>
  tombstones!: Table<Tombstone, string>
  kv!: Table<{ key: string; value: unknown }, string>
  constructor(name = 'telos') {
    super(name)
    this.version(1).stores({
      habits: 'id,archivedAt',
      logs: '[habitId+date],habitId,date',
      notes: 'date',
      seasons: 'id',
      shields: '[habitId+date]',
      kv: 'key',
    })
    this.version(2).stores({
      habits: 'id,archivedAt,seasonId',
      logs: '[habitId+date],habitId,date',
      notes: 'date',
      seasons: 'id,startsAt,endsAt',
      shields: '[habitId+date]',
      habitNotes: 'id,habitId,date,[habitId+date]',
      kv: 'key',
    })
    // v3 is additive: only the new table is declared, every existing table and row is left untouched.
    this.version(3).stores({ challenges: 'id,startsAt' })
    // v4 is additive too: permanent deletes are recorded here, for sync to read later.
    this.version(4).stores({ tombstones: 'id' })
    // v5 is additive: reflections get their own table; nothing that exists is touched.
    this.version(5).stores({ reflections: 'id,date,promptId' })
    // v6 is additive: scheduled tasks get their own table.
    this.version(6).stores({ tasks: 'id,date' })
  }
}

export async function loadAll(db: TelosDB): Promise<Data> {
  const [habits, logs, notes, habitNotes, reflections, seasons, challenges, shields, settings] = await Promise.all([
    db.habits.toArray(), db.logs.toArray(), db.notes.toArray(), db.habitNotes.toArray(), db.reflections.toArray(), db.seasons.toArray(), db.challenges.toArray(), db.shields.toArray(), db.kv.get('settings'),
  ])
  const tasks = await db.tasks.toArray()
  habits.sort((a, b) => a.order - b.order)
  challenges.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id))
  return { habits, logs, notes, habitNotes, reflections, seasons, challenges, shields, tasks, settings: { ...defaultSettings(), ...(settings?.value as Partial<Settings> | undefined) } }
}

/**
 * Replaces everything with `data`. Tombstones (permanent deletes) are sync bookkeeping, not part of a backup:
 * 'reconcile' keeps them but drops any whose habit is back in `data`, so a restore can never be undone by a later sync;
 * 'clear' removes them all, for Erase.
 */
export async function replaceAll(db: TelosDB, data: Data, tombstones: 'reconcile' | 'clear' = 'reconcile'): Promise<void> {
  await db.transaction('rw', [db.habits, db.logs, db.notes, db.habitNotes, db.reflections, db.seasons, db.challenges, db.shields, db.tombstones, db.kv, db.tasks], async () => {
    await Promise.all([db.habits.clear(), db.logs.clear(), db.notes.clear(), db.habitNotes.clear(), db.reflections.clear(), db.seasons.clear(), db.challenges.clear(), db.shields.clear()])
    await db.tasks.clear()
    await db.tasks.bulkAdd(data.tasks ?? [])
    await db.habits.bulkAdd(data.habits)
    await db.logs.bulkAdd(data.logs)
    await db.notes.bulkAdd(data.notes)
    await db.habitNotes.bulkAdd(data.habitNotes ?? [])
    await db.reflections.bulkAdd(data.reflections ?? [])
    await db.seasons.bulkAdd(data.seasons)
    await db.challenges.bulkAdd(data.challenges ?? [])
    await db.shields.bulkAdd(data.shields)
    if (tombstones === 'clear') await db.tombstones.clear()
    else await db.tombstones.bulkDelete(data.habits.map((h) => h.id))
    await db.kv.put({ key: 'settings', value: data.settings })
  })
}

/**
 * One-time move from the old localStorage state. The old entry is left in place as a safety copy.
 * Returns true when a migration ran.
 */
export async function runMigrationIfNeeded(db: TelosDB, storage: Pick<Storage, 'getItem'>, today: DateKey): Promise<boolean> {
  if ((await db.kv.get('migrated'))?.value) return false
  let data = emptyData()
  let ran = false
  try {
    const raw = storage.getItem(LEGACY_KEY)
    if (raw) { data = migrateLegacy(JSON.parse(raw), today); ran = true }
  } catch { /* unreadable legacy data: start clean, original stays untouched */ }
  if (ran) await replaceAll(db, data)
  await db.kv.put({ key: 'migrated', value: true })
  return ran
}

/** Asks the browser not to evict our data. Safari clears site storage for sites not installed to the Home Screen. */
export async function requestPersistence(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false } catch { return false }
}
