import { usePhoto } from '../../lib/photo'
import stonePath from '../../assets/stone-path.webp'
import { useMemo } from 'react'
import { challengeProgress } from '../../domain/challenge'
import type { Challenge, Data, DateKey } from '../../domain/types'
import { historyEmpty, historyLabel } from './copy'
import { SubHeading, fmtDate } from './shared'

export const finishedChallenges = (data: Data): Challenge[] =>
  data.challenges.filter((c) => c.completedAt || c.endedAt).sort((a, b) => (b.completedAt ?? b.endedAt ?? '').localeCompare(a.completedAt ?? a.endedAt ?? ''))

/** Finished attempts, newest first. Tap one to read it. */
export function ChallengeHistory({ data, today, onBack, onOpen }: { data: Data; today: DateKey; onBack: () => void; onOpen: (id: string) => void }) {
  usePhoto('peak')
  const rows = useMemo(() => finishedChallenges(data).map((c) => ({ c, count: challengeProgress(c, data, today).count })), [data, today])
  return (
    <div>
      <SubHeading title={historyLabel} detail={`${rows.length} finished`} onBack={onBack} />
      {rows.length === 0 ? <div className="overflow-hidden rounded-card bg-tint"><img src={stonePath} alt="" className="h-28 w-full object-cover" /><p className="p-5 text-muted">{historyEmpty}</p></div> : (
        <ul className="grid gap-2">
          {rows.map(({ c, count }) => (
            <li key={c.id}>
              <button type="button" onClick={() => onOpen(c.id)} className="flex min-h-[72px] w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block line-clamp-1 text-[16px] font-semibold">{c.name}</span>
                  <span className="block text-sm text-muted">{fmtDate(c.startsAt)} – {fmtDate((c.completedAt ?? c.endedAt) as DateKey)}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold" style={c.completedAt ? { color: 'var(--gold)' } : undefined}>{c.completedAt ? 'Completed' : `${count} of ${c.length} days`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div aria-hidden="true" className="h-8" />
    </div>
  )
}
