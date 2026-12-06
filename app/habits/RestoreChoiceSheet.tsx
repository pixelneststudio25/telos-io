import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import type { Data, Habit } from '../../domain/types'
import type { Store } from '../../state/store'
import { TODAY } from './ui'

export function RestoreChoiceSheet({ habit, data, store, open, onClose, onRestored }: { habit: Habit | null; data: Data; store: Store; open: boolean; onClose: () => void; onRestored: (message: string) => void }) {
  const toast = useToast()
  const today = TODAY()
  const [saving, setSaving] = useState(false)
  const availableSeasons = data.seasons.filter((season) => season.endsAt >= today && season.id !== habit?.seasonId).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const restore = async (seasonId?: string) => {
    if (!habit) return
    setSaving(true)
    try {
      if (seasonId) {
        const season = availableSeasons.find((item) => item.id === seasonId)
        await store.restoreHabitToSeason(habit.id, seasonId, today)
        onRestored(`Restored to ${season?.name ?? 'the new Season'}`)
      } else {
        await store.restoreHabit(habit.id, today)
        onRestored('Restored as an ongoing habit')
      }
      onClose()
    } catch (error) {
      toast({ message: error instanceof Error ? error.message : 'Couldn’t restore this habit.' })
    } finally { setSaving(false) }
  }
  return <Sheet open={open && !!habit} onClose={onClose} title="Restore this habit" size="auto">
    <div className="space-y-3 px-5 pb-5 pt-2">
      <p className="text-sm leading-6 text-muted">Its original Season has ended. Keep that Season in the habit’s history, or explicitly move the habit into another active or upcoming Season.</p>
      <button type="button" disabled={saving} onClick={() => void restore()} className="min-h-12 w-full rounded-control bg-ink px-4 text-sm font-semibold text-on-ink">Restore as an ongoing habit</button>
      {availableSeasons.length > 0 ? <div className="space-y-2"><p className="pt-2 text-xs font-semibold uppercase tracking-[.1em] text-muted">Or restore into a new Season</p>{availableSeasons.map((season) => <button key={season.id} type="button" disabled={saving} onClick={() => void restore(season.id)} className="flex min-h-12 w-full items-center justify-between rounded-control bg-tint px-4 text-left text-sm font-semibold"><span className="min-w-0 truncate">{season.name}</span><span className="ml-3 shrink-0 text-xs font-normal text-muted">{season.startsAt > today ? 'Coming up' : 'Active'}</span></button>)}</div> : <p className="pt-2 text-xs text-muted">There are no active or upcoming Seasons to choose from.</p>}
    </div>
  </Sheet>
}
