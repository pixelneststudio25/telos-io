import { promptById, promptTitle } from '../domain/reflectPrompts'
import type { Data, Log } from '../domain/types'

export const CSV_HEADER = ['date', 'habit', 'type', 'status', 'value', 'minutes', 'items_done'] as const

/** Quotes a text field when needed, and defuses spreadsheet formulas ("=", "+", "-", "@" at the start). */
export function csvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

function status(l: Log): string {
  if (l.skipped) return 'skipped'
  if (l.done) return 'done'
  return (l.value ?? 0) > 0 || (l.seconds ?? 0) > 0 || (l.items?.length ?? 0) > 0 ? 'partial' : 'not done'
}

/** One row per logged day and habit, oldest first. Backup is the lossless export; this one is for spreadsheets. */
export function buildCsv(data: Data): string {
  const byId = new Map(data.habits.map((h) => [h.id, h]))
  const logs = [...data.logs].sort((a, b) => a.date.localeCompare(b.date) || (byId.get(a.habitId)?.order ?? 0) - (byId.get(b.habitId)?.order ?? 0) || a.habitId.localeCompare(b.habitId))
  const rows = logs.map((l) => {
    const h = byId.get(l.habitId)
    return [
      l.date, csvText(h?.name ?? 'Deleted habit'), h?.type ?? '', status(l),
      l.value === undefined ? '' : String(l.value),
      l.seconds === undefined ? '' : String(Math.round(l.seconds / 6) / 10),
      l.items === undefined ? '' : String(l.items.length),
    ].join(',')
  })
  return [CSV_HEADER.join(','), ...rows].join('\r\n') + '\r\n'
}

export const REFLECTIONS_CSV_HEADER = ['date', 'prompt', 'chips', 'text'] as const

/** One row per reflection that has not been deleted, oldest first. Chips are written as their labels. */
export function buildReflectionsCsv(data: Data): string {
  const rows = data.reflections
    .filter((r) => !r.deletedAt)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((r) => {
      const labels = new Map((promptById(r.promptId)?.chips ?? []).map((c) => [c.id, c.label]))
      return [r.date, csvText(promptTitle(r.promptId)), csvText(r.chips.map((c) => labels.get(c) ?? c).join('; ')), csvText(r.text)].join(',')
    })
  return [REFLECTIONS_CSV_HEADER.join(','), ...rows].join('\r\n') + '\r\n'
}
