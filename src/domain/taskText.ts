import { addDays } from './dates'
import { canSchedule, type Repeat } from './taskSchedule'
import type { ClockTime, DateKey } from './types'

export interface Typed { title: string; date?: DateKey; time?: ClockTime; repeat?: Repeat }
export type Part = 'date' | 'time' | 'repeat'

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const pad = (n: number) => String(n).padStart(2, '0')

/** Reads "Pay rent Friday 9am monthly". Only clear phrases count; `skip` holds the parts the person turned down. */
export function readTask(text: string, today: DateKey, skip: ReadonlySet<Part> = new Set()): Typed {
  let rest = ` ${text} `
  const out: Typed = { title: '' }
  const take = (part: Part, pattern: string, use: (m: RegExpMatchArray) => boolean) => {
    if (skip.has(part) || out[part]) return
    const m = rest.match(new RegExp(`(?<=\\s)(?:${pattern})(?=[\\s,.!]|$)`, 'i'))
    if (m && use(m)) rest = rest.slice(0, m.index) + rest.slice(m.index! + m[0].length)
  }
  take('repeat', 'every (week|month|year)|(weekly|monthly|yearly)', (m) => { out.repeat = (m[2]?.toLowerCase() ?? `${m[1].toLowerCase()}ly`) as Repeat; return true })
  take('time', '(?:at )?(\\d{1,2})(?::([0-5]\\d))? ?(am|pm)', (m) => {
    const h = Number(m[1])
    if (h < 1 || h > 12) return false
    out.time = `${pad((h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0))}:${m[2] ?? '00'}` as ClockTime
    return true
  })
  take('time', 'at ([01]?\\d|2[0-3]):([0-5]\\d)', (m) => { out.time = `${pad(Number(m[1]))}:${m[2]}` as ClockTime; return true })
  take('date', '(today|tomorrow|next week)', (m) => { const w = m[1].toLowerCase(); out.date = addDays(today, w === 'today' ? 0 : w === 'tomorrow' ? 1 : 7); return true })
  take('date', `(?:on |next )?(${WEEKDAYS.join('|')})`, (m) => {
    const now = new Date(`${today}T00:00:00Z`).getUTCDay()
    out.date = addDays(today, (WEEKDAYS.indexOf(m[1].toLowerCase()) - now + 7) % 7 || 7)
    return true
  })
  const onDay = (day: number, name: string) => {
    const month = MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1
    const year = Number(today.slice(0, 4))
    for (const y of [year, year + 1]) {
      const d = `${y}-${pad(month)}-${pad(day)}` as DateKey
      // A 31 February rolls over, so it no longer matches and is left as typed.
      if (new Date(`${d}T00:00:00Z`).toISOString().startsWith(d) && canSchedule(d, today)) { out.date = d; return true }
    }
    return false
  }
  const safe = (day: string, name: string) => Number(day) >= 1 && Number(day) <= 31 && onDay(Number(day), name)
  take('date', `(?:on )?(0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)? ${MONTH}`, (m) => safe(m[1], m[2]))
  take('date', `(?:on )?${MONTH} (0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?`, (m) => safe(m[2], m[1]))
  const title = rest.replace(/\s+/g, ' ').trim()
  // Nothing but a date: keep the words, so there is still a title.
  out.title = title || text.trim()
  return out
}
