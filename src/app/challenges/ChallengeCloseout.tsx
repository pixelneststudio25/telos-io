import { useRef, useState } from 'react'
import { GoalLine } from '../../components/GoalLine'
import { Moment } from '../../components/Moment'
import { Sheet } from '../../components/Sheet'
import { CHALLENGE_PROMPT_ID, reflectionFor } from '../../domain/reflectMoments'
import type { Challenge, Data, DateKey } from '../../domain/types'
import type { Store } from '../../state/store'
import { closeout } from './copy'

/** Shown once for a completed challenge. Closing it records that it was seen. Quiet reward style gets no gold sweep. */
export function ChallengeCloseout({ data, store, today, onView, onReflect }: { data: Data; store: Store; today: DateKey; onView?: (id: string) => void; onReflect?: (c: Challenge) => void }) {
  const pending = data.challenges.find((c) => c.completedAt && !c.closeoutSeenAt)
  // Keep the last content around so the sheet can finish sliding away after the store updates.
  const last = useRef<Challenge | undefined>(undefined)
  if (pending) last.current = pending
  // The first completed challenge is also a badge. Decided while the sheet is open, so it stays through the slide away.
  const badge = useRef(false)
  if (pending) badge.current = !!data.settings.rewards && !data.settings.rewards.badgesSeen.includes('first-challenge')
  const c = pending ?? last.current
  const [cheered, setCheered] = useState<string | null>(null)
  const seen = (id: string) => { void store.acknowledgeChallengeCloseout(id, today).catch(() => {}) }
  if (!c) return null
  const reward = data.settings.reward
  return (<>
    {pending && reward !== 'quiet' && cheered !== pending.id && <Moment testId="challenge-moment" kind="challenge" level={reward === 'full' ? 'cinematic' : 'full'} particles={reward === 'full' ? 12 : 8}
      sound={reward === 'full' && data.settings.sound} words={{ headline: 'Challenge complete', sub: pending.name }} userName={data.settings.name.trim() || undefined} onClose={() => setCheered(pending.id)} />}
    <Sheet open={!!pending} onClose={() => seen(c.id)} title={closeout.kicker} size="auto"
      footer={<div className="grid gap-2">
        <button type="button" onClick={() => seen(c.id)} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">{closeout.done}</button>
        {onReflect && c.completedAt && <button type="button" onClick={() => { seen(c.id); onReflect(c) }} className="h-12 w-full font-semibold text-accent">{reflectionFor(data.reflections, c.completedAt, CHALLENGE_PROMPT_ID) ? closeout.reflectEdit : closeout.reflect}</button>}
        {onView && <button type="button" onClick={() => { seen(c.id); onView(c.id) }} className="h-12 w-full font-semibold text-accent">{closeout.view}</button>}
      </div>}>
      <div className="pb-4 pt-1">
        <p className="serif text-[28px] leading-[32px]">{c.name}</p>
        {badge.current && <p data-testid="closeout-badge" className="mt-2 w-fit rounded-full bg-tint px-3 py-1 text-xs font-semibold text-gold">{closeout.badge}</p>}
        <p className="mt-2 text-[15px] leading-6 text-muted">{closeout.body(c)}</p>
        {c.intention && <p className="serif mt-4 text-[19px] leading-7">“{c.intention}”</p>}
        <GoalLine value={1} complete sweep={(data.settings.reward) !== 'quiet'} thick className="mt-5" label="Challenge complete" />
      </div>
    </Sheet>
  </>)
}
