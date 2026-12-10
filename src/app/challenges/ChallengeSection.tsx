import { m, useReducedMotion } from 'motion/react'
import { GoalLine } from '../../components/GoalLine'
import { challengeProgress, evaluateChallenge, habitProblem, isChallengeOpen } from '../../domain/challenge'
import { addDays } from '../../domain/dates'
import type { Data, DateKey } from '../../domain/types'
import { riseItem } from '../../motion/tokens'
import { completedNote, historyLabel, missedNote, noEligibleNote, sectionTitle, startAgainLabel, startLabel } from './copy'
import { finishedChallenges } from './ChallengeHistory'
import { type StartPrefill, prefillFrom } from './StartChallengeSheet'

/** What to show on a card for an open challenge. Shared wording with the Today card. */
export function openLabel(c: Data['challenges'][number], data: Data, today: DateKey): string {
  const s = evaluateChallenge(c, data, today)
  if (s.status === 'upcoming') return s.startsAt === addDays(today, 1) ? 'Starts tomorrow' : 'Starts today'
  const p = challengeProgress(c, data, today)
  return `Day ${Math.max(1, p.dayNumber)} of ${c.length}`
}

/** The Progress tab's Challenges block: the running challenge, a way to start one, and the history link. */
export function ChallengeSection({ data, today, onOpen, onStart, onHistory }: {
  data: Data; today: DateKey; onOpen: (id: string) => void; onStart: (prefill?: StartPrefill) => void; onHistory: () => void
}) {
  const reduced = useReducedMotion()
  const open = data.challenges.find(isChallengeOpen)
  const finished = finishedChallenges(data)
  const last = finished[0]
  const eligible = data.habits.some((h) => !h.archivedAt && habitProblem(h) === null)
  const progress = open ? challengeProgress(open, data, today) : null

  return (
    <m.section variants={riseItem(reduced)} aria-labelledby="progress-challenges" data-testid="challenge-section">
      <h2 id="progress-challenges" className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{sectionTitle}</h2>

      {open && progress && (
        <button type="button" onClick={() => onOpen(open.id)} data-tour="challenges" data-testid="challenge-card" className="block w-full rounded-card p-5 text-left active:scale-[0.99]"
          style={{ background: 'color-mix(in srgb, var(--accent) 11%, var(--surface))' }}>
          <span className="block text-sm text-muted">{open.length}-day challenge</span>
          <span className="serif mt-1 block text-[24px] leading-[28px]">{open.name}</span>
          <span className="mt-1 block text-[15px]">{openLabel(open, data, today)}</span>
          <GoalLine value={progress.fraction} className="mt-4" label="Challenge progress" />
        </button>
      )}

      {!open && last?.endReason === 'missed' && (
        <div data-testid="challenge-ended-note" className="rounded-card bg-tint p-5">
          <p className="serif text-[20px] leading-7">{missedNote}</p>
          <p className="mt-1 text-sm text-muted">{last.name} · {challengeProgress(last, data, today).count} of {last.length} days</p>
          <button type="button" onClick={() => onStart(prefillFrom(last))} className="mt-4 h-12 rounded-control bg-ink px-5 font-semibold text-on-ink">{startAgainLabel}</button>
        </div>
      )}

      {!open && last?.completedAt && <p className="mb-3 rounded-card bg-tint p-4 text-[15px]">{completedNote(last.name)}</p>}

      {!open && (
        <>
          <button type="button" data-tour="challenges" disabled={!eligible} onClick={() => onStart()} className="mt-3 h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40">{startLabel}</button>
          {!eligible && <p className="mt-2 text-sm text-muted">{noEligibleNote}</p>}
        </>
      )}

      {finished.length > 0 && <button type="button" onClick={onHistory} className="mt-2 flex min-h-12 items-center px-1 text-[15px] font-semibold text-accent">{historyLabel}</button>}
    </m.section>
  )
}
