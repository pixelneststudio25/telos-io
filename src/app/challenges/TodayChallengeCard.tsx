import { GoalLine } from '../../components/GoalLine'
import { challengeProgress, evaluateChallenge, isChallengeOpen } from '../../domain/challenge'
import type { Challenge, Data, DateKey } from '../../domain/types'
import { todaySentence } from './copy'
import { openLabel } from './ChallengeSection'

/** The challenge to show in the Today carousel: open, and not already settled by the data. */
export function todayChallenge(data: Data, today: DateKey): Challenge | undefined {
  const c = data.challenges.find(isChallengeOpen)
  if (!c) return undefined
  const s = evaluateChallenge(c, data, today).status
  return s === 'active' || s === 'upcoming' ? c : undefined
}

/** Carousel card: the day count, the goal line and one sentence about today. */
export function TodayChallengeCard({ challenge, data, today, onOpen }: { challenge: Challenge; data: Data; today: DateKey; onOpen: (id: string) => void }) {
  const p = challengeProgress(challenge, data, today)
  const upcoming = challenge.startsAt > today
  return (
    <button type="button" onClick={() => onOpen(challenge.id)} data-testid="challenge-today-card" aria-label={`${challenge.name}, ${openLabel(challenge, data, today)}. Open challenge`}
      className="flex h-full min-h-[132px] w-full flex-col rounded-card border-2 border-dashed border-[var(--progress)] p-5 text-left" style={{ background: 'color-mix(in srgb, var(--accent) 11%, var(--surface))' }}>
      <span className="text-sm text-muted">Challenge</span>
      <span className="serif mt-1 block text-[24px] leading-[28px]">{challenge.name}</span>
      <span className="mt-1 block text-[15px]">{openLabel(challenge, data, today)}</span>
      <GoalLine value={p.fraction} className="mt-auto" label="Challenge progress" />
      {!upcoming && p.todayState && todaySentence[p.todayState] && <span className="mt-3 block text-sm text-muted">{todaySentence[p.todayState]}</span>}
    </button>
  )
}
