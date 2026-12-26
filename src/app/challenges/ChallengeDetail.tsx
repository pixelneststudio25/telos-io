import { usePhoto } from '../../lib/photo'
import { useMemo, useState } from 'react'
import { m, useReducedMotion } from 'motion/react'
import { Sheet } from '../../components/Sheet'
import { Icon, type IconName } from '../../icons'
import { challengeProgress, evaluateChallenge } from '../../domain/challenge'
import { addDays } from '../../domain/dates'
import { isDone, isScheduled } from '../../domain/schedule'
import { makeCtx } from '../../domain/today'
import type { Challenge, Data, DateKey } from '../../domain/types'
import { duration, ease } from '../../motion/tokens'
import type { Store } from '../../state/store'
import { dayLabel, endedCopy, startAgainLabel, todaySentence } from './copy'
import { GOLD, SegmentLine, SubHeading, fmtDate } from './shared'

const HISTORY_PREVIEW = 10

/** One challenge: color hero, segmented goal line, today's status, the set, the attempt so far. */
export function ChallengeDetail({ challenge, data, store, today, onBack, onStartAgain }: {
  challenge: Challenge; data: Data; store: Store; today: DateKey; onBack: () => void; onStartAgain: (c: Challenge) => void
}) {
  usePhoto('peak')
  const reduced = useReducedMotion()
  const [confirmStop, setConfirmStop] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const status = useMemo(() => evaluateChallenge(challenge, data, today), [challenge, data, today])
  const prog = useMemo(() => challengeProgress(challenge, data, today), [challenge, data, today])
  const ctx = useMemo(() => makeCtx(data), [data])

  const completed = status.status === 'completed'
  const ended = status.status === 'ended'
  const upcoming = status.status === 'upcoming'
  const finished = completed || ended
  const tone = completed ? 'gold' : ended ? 'quiet' : 'accent'
  const background = completed ? GOLD : ended ? 'color-mix(in srgb, var(--ink) 6%, var(--surface))' : 'linear-gradient(160deg, color-mix(in srgb, var(--accent) 34%, var(--surface)), color-mix(in srgb, var(--accent) 12%, var(--surface)))'
  const sweep = completed && data.settings.reward !== 'quiet' && !reduced

  const kicker = completed ? 'Challenge complete' : ended ? 'Challenge ended' : upcoming ? 'Challenge' : `${challenge.length}-day challenge`
  const headline = completed ? `${challenge.length} of ${challenge.length} days`
    : ended ? `${prog.count} of ${challenge.length} days`
    : upcoming ? (status.startsAt === addDays(today, 1) ? 'Starts tomorrow' : 'Starts today')
    : `Day ${Math.max(1, prog.dayNumber)} of ${challenge.length}`
  const sub = completed ? `Finished ${fmtDate(status.date)}`
    : ended ? endedCopy(status.reason)
    : upcoming ? `Your first day is ${fmtDate(status.startsAt)}.`
    : todaySentence[prog.todayState ?? 'open']

  const history = useMemo(() => [...prog.days].filter((d) => d.state !== 'future').reverse(), [prog.days])
  const shown = showAll ? history : history.slice(0, HISTORY_PREVIEW)
  const habits = challenge.habitIds.map((id) => data.habits.find((h) => h.id === id)).filter((h): h is NonNullable<typeof h> => !!h)
  const live = status.status === 'active'

  const todayStatus = (h: (typeof habits)[number]): string => {
    if (!live || h.archivedAt || h.weeklyTarget) return h.archivedAt ? 'Archived' : h.weeklyTarget ? 'Not counted' : ''
    if (!isScheduled(h, today, ctx)) return 'Not today'
    return isDone(h, ctx.log(h.id, today), today) ? 'Done' : 'Due today'
  }

  const stop = async () => { setConfirmStop(false); try { await store.endChallenge(challenge.id, 'stopped', today) } catch { /* the store reports save failures */ } }

  return (
    <div>
      <SubHeading title={challenge.name} detail={`${challenge.length} days · ${fmtDate(challenge.startsAt)}${finished ? ` – ${fmtDate(status.status === 'completed' || status.status === 'ended' ? status.date : today)}` : ''}`} onBack={onBack} />

      <p className="sr-only" role="status" aria-live="polite">{`${kicker}. ${headline}. ${sub}`}</p>
      <m.section data-testid="challenge-hero" data-tone={tone} aria-label="Challenge status" className="relative overflow-hidden rounded-[28px] p-6"
        style={{ background, color: completed ? 'var(--on-gold)' : 'var(--ink)' }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? duration.feedback : duration.move, ease: ease.out }}>
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] opacity-70">{kicker}</p>
        <h2 className="serif mt-2 text-[40px] leading-[44px]">{headline}</h2>
        <p className="mt-2 max-w-[34ch] text-[15px] leading-6 opacity-80">{sub}</p>
        <div className="mt-5"><SegmentLine count={prog.count} length={challenge.length} complete={completed} label="Challenge progress" /></div>
        {sweep && <m.div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: 'linear-gradient(90deg, transparent, rgb(255 255 255 / 0.55), transparent)' }}
          initial={{ x: '-110%' }} animate={{ x: '340%' }} transition={{ duration: 0.65, ease: ease.out }} />}
      </m.section>

      {challenge.intention && <p className="serif mt-5 text-[19px] leading-7">“{challenge.intention}”</p>}

      <section aria-labelledby="challenge-set" className="mt-6">
        <h2 id="challenge-set" className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Habits in the set</h2>
        <ul className="grid gap-2">
          {habits.map((h) => (
            <li key={h.id} className="flex min-h-14 items-center gap-3 rounded-card bg-surface px-3 py-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: `hsl(${h.hue} 68% 52% / .13)`, color: `hsl(${h.hue} 60% var(--lightness))` }}><Icon name={h.icon as IconName} size={20} /></span>
              <span className="min-w-0 flex-1 line-clamp-2 text-[15px] font-semibold">{h.name}</span>
              <span className="shrink-0 text-sm text-muted">{todayStatus(h)}</span>
            </li>
          ))}
        </ul>
        {habits.length < challenge.habitIds.length && (() => { const n = challenge.habitIds.length - habits.length; return <p className="mt-2 px-1 text-sm leading-5 text-muted">{n === 1 ? 'A habit' : `${n} habits`} you deleted {n === 1 ? 'isn’t' : 'aren’t'} listed. The result stays as it was.</p> })()}
      </section>

      {history.length > 0 && (
        <section aria-labelledby="challenge-history" className="mt-6">
          <h2 id="challenge-history" className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">This attempt</h2>
          <ul className="divide-y divide-[var(--line)] rounded-card bg-surface px-4">
            {shown.map((d) => (
              <li key={d.key} className="flex min-h-12 items-center justify-between text-[15px]">
                <span>{d.key === today ? 'Today' : fmtDate(d.key)}</span>
                <span className="text-muted">{dayLabel[d.state]}</span>
              </li>
            ))}
          </ul>
          {history.length > HISTORY_PREVIEW && (
            <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="mt-2 min-h-12 px-1 text-sm font-semibold text-accent">{showAll ? 'Show fewer days' : `Show all ${history.length} days`}</button>
          )}
        </section>
      )}

      <div className="mt-8 grid gap-3">
        {finished && <button type="button" onClick={() => onStartAgain(challenge)} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">{startAgainLabel}</button>}
        {!finished && <button type="button" onClick={() => setConfirmStop(true)} className="min-h-12 text-[15px] font-semibold text-muted">Stop challenge</button>}
      </div>
      <div aria-hidden="true" className="h-8" />

      <Sheet open={confirmStop} onClose={() => setConfirmStop(false)} title="Stop this challenge?" size="auto"
        footer={<div className="grid gap-2"><button type="button" onClick={stop} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Stop challenge</button><button type="button" onClick={() => setConfirmStop(false)} className="h-12 w-full font-semibold text-muted">Keep going</button></div>}>
        <p className="pb-4 pt-1 text-[15px] leading-6 text-muted">It stays in your history, and you can start again any time.</p>
      </Sheet>
    </div>
  )
}
