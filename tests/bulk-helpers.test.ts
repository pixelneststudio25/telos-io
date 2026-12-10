import { describe, expect, it } from 'vitest'
import { archiveWarnings, bulkMessage, movableSeasons, pauseChoices } from '../src/domain/bulk'
import { challenge, D, dataWith, habit, season } from './helpers'

describe('bulkMessage', () => {
  it('says what changed and what was left alone', () => {
    expect(bulkMessage('pause', 3, [])).toBe('Paused 3')
    expect(bulkMessage('pause', 3, [{ reason: 'already' }])).toBe('Paused 3. 1 was already paused.')
    expect(bulkMessage('pause', 2, [{ reason: 'already' }, { reason: 'already' }])).toBe('Paused 2. 2 were already paused.')
    expect(bulkMessage('resume', 1, [{ reason: 'already' }])).toBe('Resumed 1. 1 wasn’t paused.')
    expect(bulkMessage('move', 2, [{ reason: 'other-season' }], 'Spring')).toBe('Moved 2 to Spring. 1 is in another Season.')
    expect(bulkMessage('archive', 4, [])).toBe('Archived 4')
  })
  it('explains when nothing happened', () => {
    expect(bulkMessage('pause', 0, [{ reason: 'already' }, { reason: 'already' }])).toBe('Nothing to pause. 2 were already paused.')
    expect(bulkMessage('move', 0, [{ reason: 'other-season' }, { reason: 'archived' }])).toBe('Nothing moved. 1 is in another Season. 1 is archived.')
    expect(bulkMessage('resume', 0, [{ reason: 'already' }])).toBe('Nothing to resume. 1 wasn’t paused.')
  })
})

describe('pauseChoices', () => {
  const paused = habit({ id: 'p', pauses: [{ from: D.mon }] })
  const running = habit({ id: 'r' })
  it('offers Pause for running habits and Resume for paused ones', () => {
    expect(pauseChoices([running], D.wed)).toEqual({ canPause: true, canResume: false })
    expect(pauseChoices([paused], D.wed)).toEqual({ canPause: false, canResume: true })
    expect(pauseChoices([paused, running], D.wed)).toEqual({ canPause: true, canResume: true })
  })
})

describe('archiveWarnings', () => {
  const hs = [habit({ id: 'a', seasonId: 's1' }), habit({ id: 'b' })]
  it('names running challenges and current Seasons the selection belongs to', () => {
    const open = challenge({ id: 'c1', name: 'Open', length: 7, habitIds: ['a'], startsAt: D.mon })
    const ended = challenge({ id: 'c2', name: 'Over', length: 7, habitIds: ['a'], startsAt: D.mon, endedAt: D.tue })
    const s1 = season({ id: 's1', name: 'Spring', startsAt: '2026-12-01', endsAt: '2026-12-31', habitIds: ['a'] })
    const old = season({ id: 's0', name: 'Old', startsAt: '2026-01-01', endsAt: '2026-01-31', habitIds: [] })
    const d = dataWith({ habits: hs, challenges: [open, ended], seasons: [s1, old] })
    const w = archiveWarnings(['a'], d, D.fri)
    expect(w.challenges.map((c) => c.name)).toEqual(['Open'])
    expect(w.seasons.map((s) => s.name)).toEqual(['Spring'])
    expect(archiveWarnings(['b'], d, D.fri)).toEqual({ challenges: [], seasons: [] })
  })
})

describe('movableSeasons', () => {
  it('lists current and upcoming Seasons, soonest first, and no past ones', () => {
    const d = dataWith({ seasons: [
      season({ id: 'x', name: 'Later', startsAt: '2027-01-01', endsAt: '2027-01-31' }),
      season({ id: 'y', name: 'Done', startsAt: '2026-01-01', endsAt: '2026-01-31' }),
      season({ id: 'z', name: 'Now', startsAt: '2026-12-01', endsAt: '2026-12-31' }),
    ] })
    expect(movableSeasons(d, '2026-12-04').map((s) => s.name)).toEqual(['Now', 'Later'])
  })
})

describe('deletionImpact', () => {
  it('counts what a permanent delete would remove', async () => {
    const { deletionImpact } = await import('../src/domain/bulk')
    const hs = [habit({ id: 'x', archivedAt: D.mon }), habit({ id: 'y', archivedAt: D.mon }), habit({ id: 'a' })]
    const note = (id: string, habitId: string, deletedAt?: string) => ({ id, habitId, date: D.mon, text: 't', createdAt: 'c', updatedAt: 'u', ...(deletedAt ? { deletedAt } : {}) })
    const fin = challenge({ id: 'c', name: 'Done', length: 7, habitIds: ['x'], startsAt: D.mon, completedAt: D.tue })
    const d = dataWith({ habits: hs, logs: [{ habitId: 'x', date: D.mon, done: true }, { habitId: 'x', date: D.tue, done: true }, { habitId: 'a', date: D.mon, done: true }], habitNotes: [note('1', 'x'), note('2', 'x', 'gone'), note('3', 'a')], challenges: [fin] })
    expect(deletionImpact(['x', 'y', 'a'], d)).toEqual({ habits: 2, days: 3 - 1 + 0, notes: 1, finishedChallenges: 1 })
  })
})
