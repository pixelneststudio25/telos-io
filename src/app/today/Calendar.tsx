import { useRef, useState } from 'react'
import { addDays } from '../../domain/dates'
import { canSchedule } from '../../domain/taskSchedule'
import type { DateKey } from '../../domain/types'

export const utc = (d: DateKey) => new Date(`${d}T00:00:00Z`)
export const dayLabel = (d: DateKey) => utc(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

const arrow = 'grid size-11 place-items-center rounded-full bg-tint text-lg disabled:opacity-30'

export function Calendar({ value, today, marked, onPick }: { value: DateKey; today: DateKey; marked: ReadonlySet<DateKey>; onPick: (d: DateKey) => void }) {
  const [month, setMonth] = useState(value.slice(0, 7))
  const [way, setWay] = useState('')
  const start = useRef<{ x: number; y: number } | null>(null)
  const [y, mo] = month.split('-').map(Number)
  const first = `${month}-01` as DateKey
  const blanks = (utc(first).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  const lowest = today.slice(0, 7)
  const highest = addDays(today, 366).slice(0, 7)
  const shift = (by: 1 | -1) => {
    const to = new Date(Date.UTC(y, mo - 1 + by, 1)).toISOString().slice(0, 7)
    if (to < lowest || to > highest) return
    setWay(by > 0 ? 'task-next' : 'task-prev')
    setMonth(to)
  }
  return (
    // data-vaul-no-drag keeps a sideways swipe from moving the sheet.
    <div data-vaul-no-drag className="touch-pan-y overflow-hidden"
      onTouchStart={(e) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
      onTouchEnd={(e) => {
        const from = start.current
        start.current = null
        if (!from) return
        const dx = e.changedTouches[0].clientX - from.x
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - from.y)) shift(dx < 0 ? 1 : -1)
      }}>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" disabled={month <= lowest} className={arrow} onClick={() => shift(-1)}>‹</button>
        <p className="serif text-[20px]" aria-live="polite">{utc(first).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
        <button type="button" aria-label="Next month" disabled={month >= highest} className={arrow} onClick={() => shift(1)}>›</button>
      </div>
      <div key={month} className={`mt-2 grid grid-cols-7 text-center ${way}`}>
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="text-[12px] font-semibold text-muted">{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}` as DateKey
          return (
            <button key={d} type="button" aria-label={marked.has(d) ? `${dayLabel(d)}, has tasks` : dayLabel(d)} aria-pressed={d === value} disabled={!canSchedule(d, today)} onClick={() => onPick(d)}
              className={`mx-auto flex h-11 w-full max-w-11 flex-col items-center justify-center rounded-2xl text-sm disabled:opacity-30 ${d === value ? 'bg-ink text-on-ink' : d === today ? 'border border-[var(--gold)]' : ''}`}>
              {i + 1}
              <span aria-hidden="true" className={`size-1.5 rounded-full ${marked.has(d) ? 'bg-[var(--gold)]' : ''}`} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
