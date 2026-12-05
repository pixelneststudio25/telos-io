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
