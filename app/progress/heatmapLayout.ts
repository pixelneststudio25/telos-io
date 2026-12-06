import type { HeatCell } from '../../domain/progress'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const monthName = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1]

/**
 * Month names above the columns. A month is named over the column that holds its first day, and the first column
 * is always named. A label never sits closer than 2 columns to the last one, so names cannot overlap.
 */
export function monthLabels(cells: HeatCell[]): { col: number; label: string }[] {
  const out: { col: number; label: string }[] = []
  let lastCol = -10
  for (let col = 0; col * 7 < cells.length; col++) {
    const week = cells.slice(col * 7, col * 7 + 7)
    const first = col === 0 ? week[0] : week.find((c) => c.state !== 'future' && c.date.endsWith('-01'))
    if (!first || col - lastCol < 2) continue
    out.push({ col, label: monthName(first.date) })
    lastCol = col
  }
  return out
}

/** Row labels in week order. Only every other row is shown to keep the column quiet. */
export function weekdayLabels(weekStart: 0 | 1): (string | null)[] {
  return Array.from({ length: 7 }, (_, i) => (i % 2 === 0 ? DAYS[(weekStart + i) % 7] : null))
}

/** Index of the last cell that is not in the future. Cells run column by column, so index = week * 7 + row. */
export const lastLiveIndex = (cells: HeatCell[]) => {
  for (let i = cells.length - 1; i >= 0; i--) if (cells[i].state !== 'future') return i
  return 0
}

/** Arrow-key target inside the grid, or null when the move would leave it or land in the future. */
export function neighbor(cells: HeatCell[], index: number, key: string): number | null {
  const last = lastLiveIndex(cells)
  const row = index % 7
  let next: number | null = null
  if (key === 'ArrowRight') next = index + 7
  else if (key === 'ArrowLeft') next = index - 7
  else if (key === 'ArrowDown') next = row < 6 ? index + 1 : null
  else if (key === 'ArrowUp') next = row > 0 ? index - 1 : null
  else if (key === 'Home') next = 0
  else if (key === 'End') next = last
  return next === null || next < 0 || next > last ? null : next
}
