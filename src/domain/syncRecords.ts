import { defaultSettings, type Data, type Settings } from './types'

/** The app's data as flat "kind/id" items, the shape the `records` table stores. */
export type Kind = 'habit' | 'log' | 'note' | 'habit_note' | 'reflection' | 'season' | 'challenge' | 'shield' | 'settings' | 'task'
export type Items = Map<string, unknown>

const LISTS = [
  ['habit', 'habits'], ['log', 'logs'], ['note', 'notes'], ['habit_note', 'habitNotes'], ['reflection', 'reflections'],
  ['season', 'seasons'], ['challenge', 'challenges'], ['shield', 'shields'], ['task', 'tasks'],
] as const

/** These belong to the phone, not the person, and are never synced. */
const DEVICE_ONLY = ['remindersOn', 'haptics', 'sound', 'lastBackupAt'] as const

export const keyOf = (kind: Kind, id: string) => `${kind}/${id}`
export const splitKey = (key: string): { kind: Kind; id: string } => {
  const i = key.indexOf('/')
  return { kind: key.slice(0, i) as Kind, id: key.slice(i + 1) }
}

/** Same content, same text, whatever order the database returns the fields in. */
export function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  const o = value as Record<string, unknown>
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`
}

function idOf(kind: Kind, row: any): string {
  if (kind === 'log' || kind === 'shield') return `${row.habitId}|${row.date}`
  return kind === 'note' ? row.date : row.id
}

export function toItems(data: Data): Items {
  const out: Items = new Map()
  for (const [kind, field] of LISTS) for (const row of (data[field] ?? []) as unknown[]) out.set(keyOf(kind, idOf(kind, row)), row)
  const settings: Partial<Settings> = { ...data.settings }
  for (const k of DEVICE_ONLY) delete settings[k]
  out.set(keyOf('settings', 'settings'), settings)
  return out
}

/** Rebuilds app data from items. `local` supplies the settings that stay on this phone. */
export function fromItems(items: Items, local: Data): Data {
  const data = { ...local } as Data
  const lists: Record<string, unknown[]> = {}
  for (const [, field] of LISTS) lists[field] = []
  let settings: Partial<Settings> = {}
  for (const [key, value] of items) {
    const { kind } = splitKey(key)
    if (kind === 'settings') settings = value as Partial<Settings>
    else { const field = LISTS.find(([k]) => k === kind)?.[1]; if (field) lists[field].push(value) }
  }
  Object.assign(data, lists)
  const kept = Object.fromEntries(DEVICE_ONLY.filter((k) => local.settings[k] !== undefined).map((k) => [k, local.settings[k]]))
  data.settings = { ...defaultSettings(), ...settings, ...kept }
  data.habits.sort((a, b) => a.order - b.order)
  data.challenges.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id))
  return data
}
