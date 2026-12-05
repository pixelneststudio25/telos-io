import { SettingsGroup, SettingsRow } from '../../components/settings'
import type { Data, DateKey } from '../../domain/types'
import { fmtDate } from '../challenges/shared'

/** A Season is built and edited in Habits. This page shows where they stand and opens that screen. */
export function SeasonsPage({ data, today, onOpen }: { data: Data; today: DateKey; onOpen: () => void }) {
  const seasons = [...data.seasons].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const state = (s: Data['seasons'][number]) => (s.endsAt < today ? 'Ended' : s.startsAt > today ? 'Upcoming' : 'Running')
  return (
    <div className="pb-8">
      {seasons.length === 0
        ? <p className="rounded-card bg-surface p-5 text-[15px] leading-6 text-muted">No Seasons yet. A Season is a stretch of weeks with a focus and the habits that belong to it.</p>
        : <SettingsGroup title="Your Seasons">{seasons.map((s) => <SettingsRow key={s.id} label={s.name} value={`${state(s)} · ${fmtDate(s.startsAt)} – ${fmtDate(s.endsAt)}`} />)}</SettingsGroup>}
      <button type="button" onClick={onOpen} className="mt-6 h-14 w-full rounded-control bg-ink font-semibold text-on-ink">{seasons.length ? 'Open Seasons' : 'Create a Season'}</button>
      <p className="mt-3 px-1 text-xs leading-5 text-muted">Seasons open in Habits, where you can edit them. Season dates never move for Pause.</p>
    </div>
  )
}
