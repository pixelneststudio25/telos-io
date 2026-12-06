import { useEffect, useMemo, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { yearStats } from '../../domain/progress'
import type { Data, DateKey } from '../../domain/types'
import { drawYearCard, renderCardBlob, shareImage, YEAR_SIZE } from '../../lib/shareCard'

/** A full week of habits first, so the card never shows a thin, flattering-looking year. */
export const YEAR_MIN_ACTIVE_DAYS = 7

const SHARE_NOTE = { shared: '', saved: 'Saved to your downloads.', cancelled: '', failed: 'Couldn’t share or save. Try again.' } as const

/** Telos Year: a card to keep or share. Habit names stay off the picture unless the person turns them on. */
export function YearCard({ data, today }: { data: Data; today: DateKey }) {
  const year = Number(today.slice(0, 4))
  const stats = useMemo(() => yearStats(data, year, today), [data, year, today])
  const [open, setOpen] = useState(false)
  const [showName, setShowName] = useState(false)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const weekStart = data.settings.weekStart

  useEffect(() => {
    if (!open) return
    let alive = true
    let made: string | null = null
    void renderCardBlob(YEAR_SIZE, (ctx) => drawYearCard(ctx, stats, { showName, weekStart, today })).then((b) => {
      if (!alive) return
      setBlob(b)
      if (b) { made = URL.createObjectURL(b); setUrl(made) } else { setUrl(null) }
    })
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [open, showName, stats, weekStart, today])

  if (stats.activeDays < YEAR_MIN_ACTIVE_DAYS) return null

  const share = async () => {
    if (!blob) return
    setNote(SHARE_NOTE[await shareImage(blob, `telos-year-${year}.png`, `My Telos year ${year}`)])
  }

  return (
    <>
      <section aria-labelledby="year-title" data-testid="year-card" className="rounded-card bg-surface p-5">
        <h2 id="year-title" className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Your Telos year</h2>
        <p className="serif mt-2 text-[28px] leading-[34px]">{stats.completed} {stats.completed === 1 ? 'habit' : 'habits'} completed in {year}</p>
        <p className="mt-1 text-[15px] leading-6 text-muted">{stats.activeDays} active days · {stats.perfectDays} perfect · best streak {stats.bestStreak}</p>
        <button type="button" onClick={() => { setNote(''); setOpen(true) }} className="mt-4 h-12 w-full rounded-control bg-ink font-semibold text-on-ink">Make my card</button>
      </section>
      <Sheet open={open} onClose={() => setOpen(false)} title="Your Telos year" footer={
        <div className="space-y-2">
          <button type="button" disabled={!blob} onClick={() => void share()} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40">Share</button>
          <p role="status" aria-live="polite" className="min-h-5 text-center text-sm text-muted">{note}</p>
        </div>
      }>
        <div className="pb-4">
          {url ? <img src={url} alt={`Your Telos year ${year}: ${stats.completed} habits completed`} className="mx-auto w-full max-w-sm rounded-card" /> : <p className="py-16 text-center text-sm text-muted">{blob === null && open ? 'Drawing your card…' : ''}</p>}
          <label className="mt-4 flex min-h-12 items-center justify-between gap-4 text-[16px] font-medium">
            <span>Show my most-done habit</span>
            <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} className="size-6" />
          </label>
          <p className="mt-1 text-xs leading-5 text-muted">The card is drawn on this phone. Nothing is uploaded unless you share it.</p>
        </div>
      </Sheet>
    </>
  )
}
