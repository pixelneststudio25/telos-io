import type { Challenge, Data, DateKey, Habit, Season } from './types'
import { isChallengeOpen } from './challenge'
import { seasonStatus } from './habitsView'
import { habitPausedOn } from './schedule'
import type { BulkSkip } from '../state/store'

export type BulkAction = 'archive' | 'pause' | 'resume' | 'move'

/** Which of Pause and Resume make sense for this selection: Pause when any are running, Resume when any are paused. */
export function pauseChoices(habits: Habit[], today: DateKey): { canPause: boolean; canResume: boolean } {
  const paused = habits.filter((h) => habitPausedOn(h, today)).length
  return { canPause: paused < habits.length, canResume: paused > 0 }
}

/** Running challenges and Seasons that the selected habits belong to, so archiving can say so first. */
export function archiveWarnings(ids: string[], data: Data, today: DateKey): { challenges: Challenge[]; seasons: Season[] } {
  const picked = new Set(ids)
  const challenges = data.challenges.filter((c) => isChallengeOpen(c) && c.habitIds.some((id) => picked.has(id)))
  const seasons = data.seasons.filter((s) => seasonStatus(s, today) !== 'past' && data.habits.some((h) => picked.has(h.id) && h.seasonId === s.id))
  return { challenges, seasons }
}

/** Seasons a habit can still be moved into: current and upcoming ones. */
export const movableSeasons = (data: Data, today: DateKey): Season[] =>
  data.seasons.filter((s) => seasonStatus(s, today) !== 'past').sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.name.localeCompare(b.name))

const count = (skipped: { reason: BulkSkip }[], reason: BulkSkip) => skipped.filter((s) => s.reason === reason).length
const were = (n: number, one: string, many: string) => n === 1 ? `1 ${one}` : `${n} ${many}`

/** The toast after a bulk action. It always says what was left alone, so nothing changes silently. */
export function bulkMessage(action: BulkAction, changed: number, skipped: { reason: BulkSkip }[], seasonName = ''): string {
  const already = count(skipped, 'already')
  const other = count(skipped, 'other-season')
  const archived = count(skipped, 'archived')
  const rest = skipped.length - already - other - archived
  const notes: string[] = []
  if (action === 'pause' && already) notes.push(`${were(already, 'was already paused', 'were already paused')}.`)
  if (action === 'resume' && already) notes.push(`${were(already, 'wasn’t paused', 'weren’t paused')}.`)
  if (action === 'move' && already) notes.push(`${were(already, 'was already there', 'were already there')}.`)
  if (action === 'archive' && already) notes.push(`${were(already, 'was already archived', 'were already archived')}.`)
  if (other) notes.push(`${were(other, 'is in another Season', 'are in another Season')}.`)
  if (archived) notes.push(`${were(archived, 'is archived', 'are archived')}.`)
  if (rest) notes.push(`${were(rest, 'could not be found', 'could not be found')}.`)
  const head = changed
    ? action === 'pause' ? `Paused ${changed}`
      : action === 'resume' ? `Resumed ${changed}`
      : action === 'archive' ? `Archived ${changed}`
      : `Moved ${changed} to ${seasonName}`
    : action === 'pause' ? 'Nothing to pause'
      : action === 'resume' ? 'Nothing to resume'
      : action === 'archive' ? 'Nothing to archive'
      : 'Nothing moved'
  return [`${head}${notes.length ? '.' : ''}`, ...notes].join(' ')
}

/** What a permanent delete would remove, counted before the person confirms. */
export function deletionImpact(ids: string[], data: Data): { habits: number; days: number; notes: number; finishedChallenges: number } {
  // Only archived habits can be deleted, so only they count.
  const picked = new Set(data.habits.filter((h) => ids.includes(h.id) && h.archivedAt).map((h) => h.id))
  const logs = data.logs.filter((l) => picked.has(l.habitId))
  return {
    habits: picked.size,
    days: new Set(logs.map((l) => `${l.habitId}|${l.date}`)).size,
    notes: data.habitNotes.filter((n) => picked.has(n.habitId) && !n.deletedAt).length,
    finishedChallenges: data.challenges.filter((c) => (c.endedAt || c.completedAt) && c.habitIds.some((id) => picked.has(id))).length,
  }
}
