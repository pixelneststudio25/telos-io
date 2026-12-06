import { useRef } from 'react'
import { GoalLine } from '../../components/GoalLine'
import { Sheet } from '../../components/Sheet'
import type { Challenge, Data, DateKey } from '../../domain/types'
import type { Store } from '../../state/store'
import { closeout } from './copy'

/** Shown once for a completed challenge. Closing it records that it was seen. Quiet reward style gets no gold sweep. */
export function ChallengeCloseout({ data, store, today, onView }: { data: Data; store: Store; today: DateKey; onView?: (id: string) => void }) {
  const pending = data.challenges.find((c) => c.completedAt && !c.closeoutSeenAt)
  // Keep the last content around so the sheet can finish sliding away after the store updates.
  const last = useRef<Challenge | undefined>(undefined)
  if (pending) last.current = pending
  const c = pending ?? last.current
  const seen = (id: string) => { void store.acknowledgeChallengeCloseout(id, today).catch(() => {}) }
  if (!c) return null
  return (
    <Sheet open={!!pending} onClose={() => seen(c.id)} title={closeout.kicker} size="auto"
      footer={<div className="grid gap-2">
        <button type="button" onClick={() => seen(c.id)} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">{closeout.done}</button>
        {onView && <button type="button" onClick={() => { seen(c.id); onView(c.id) }} className="h-12 w-full font-semibold text-accent">{closeout.view}</button>}
      </div>}>
      <div className="px-5 pb-4 pt-1">
        <p className="serif text-[28px] leading-[32px]">{c.name}</p>
        <p className="mt-2 text-[15px] leading-6 text-muted">{closeout.body(c)}</p>
        {c.intention && <p className="serif mt-4 text-[19px] leading-7">“{c.intention}”</p>}
        <GoalLine value={1} complete sweep={(data.settings.reward) !== 'quiet'} thick className="mt-5" label="Challenge complete" />
      </div>
    </Sheet>
  )
}
