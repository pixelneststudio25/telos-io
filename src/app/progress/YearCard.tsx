import { useMemo, useState } from 'react'
import { CardPreview } from '../../components/CardPreview'
import { yearStats } from '../../domain/progress'
import type { Data, DateKey } from '../../domain/types'
import { drawYearCard } from '../../lib/shareCard'

/** A full week of habits first, so the card never shows a thin, flattering-looking year. */
export const YEAR_MIN_ACTIVE_DAYS = 7

/** Telos Year: a card to keep or share. Habit names stay off the picture unless the person turns them on. */
export function YearCard({ data, today }: { data: Data; today: DateKey }) {
  const year = Number(today.slice(0, 4))
  const stats = useMemo(() => yearStats(data, year, today), [data, year, today])
  const [open, setOpen] = useState(false)
  const weekStart = data.settings.weekStart
  const userName = data.settings.name.trim() || undefined

  if (stats.activeDays < YEAR_MIN_ACTIVE_DAYS) return null

  return (
    <>
      <section aria-labelledby="year-title" data-testid="year-card" className="card card-reward">
        <h2 id="year-title" className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Your Telos year</h2>
        <p className="serif mt-2 text-[28px] leading-[34px]">{stats.completed} {stats.completed === 1 ? 'habit' : 'habits'} completed in {year}</p>
        <p className="mt-1 text-[15px] leading-6 text-muted">{stats.activeDays} active days · {stats.perfectDays} perfect · best streak {stats.bestStreak}</p>
        <button type="button" onClick={() => { setOpen(true) }} className="mt-4 h-12 w-full rounded-control bg-ink font-semibold text-on-ink">Make my card</button>
      </section>
      <CardPreview open={open} onClose={() => setOpen(false)} title="Your Telos year" kind="year"
        draw={(ctx, o, c) => drawYearCard(ctx, stats, { showName: c.showHabit, name: c.showName ? userName : undefined, weekStart, today, ...o })}
        hasName={!!userName} habitLabel="Show my most-done habit" filename={`telos-year-${year}.png`} message={`My Telos year ${year}`}
        alt={`Your Telos year ${year}: ${stats.completed} habits completed`} />
    </>
  )
}
