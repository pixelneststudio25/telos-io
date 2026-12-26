import { describe, expect, it } from 'vitest'
import { freshStart } from '../src/domain/freshStart'
import { derivedBadges } from '../src/domain/badges'
import { levelView } from '../src/domain/level'
import { pendingRewards } from '../src/domain/rewards'
import { getHabitMetrics } from '../src/domain/habitMetrics'
import { longestStreak } from '../src/domain/insights'
import { makeCtx } from '../src/domain/today'
import { parseBackup, serializeBackup } from '../src/state/backup'
import { dataWith, doneOn, habit } from './helpers'

const TODAY = '2026-12-26'
const before = () => dataWith({
  habits: [habit({ createdAt: '2026-12-01' }), habit({ id: 'old', createdAt: '2026-11-01', archivedAt: '2026-11-20', endsAt: '2026-11-19', order: 1 }), habit({ id: 'later', createdAt: '2027-01-05', seasonId: 'next', order: 2 })],
  logs: doneOn(...Array.from({ length: 20 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`)),
  shields: [{ habitId: 'h1', date: '2026-12-21' }],
  challenges: [{ id: 'c', name: 'Seven', length: 7, habitIds: ['h1'], startsAt: '2026-12-01', completedAt: '2026-12-07' }],
  seasons: [{ id: 'past', name: 'November', startsAt: '2026-11-01', endsAt: '2026-11-30', habitIds: ['old'] }, { id: 'next', name: 'January', startsAt: '2027-01-05', endsAt: '2027-01-30', habitIds: ['later'] }],
  notes: [{ date: '2026-12-02', text: 'a day' }],
  habitNotes: [{ id: 'n', habitId: 'h1', date: '2026-12-02', text: 'note', createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z' }],
  reflections: [{ id: 'r', date: '2026-12-02', promptId: 'p', chips: [], text: 'words', createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z' }],
  settings: { ...dataWith().settings, name: 'Code', rewards: { badgesSeen: ['streak-7'], levelSeen: 2 } },
})

describe('freshStart', () => {
  const after = freshStart(before(), TODAY)
  it('does not change what it was given', () => {
    const d = before(); const copy = structuredClone(d); freshStart(d, TODAY); expect(d).toEqual(copy)
  })
  it('clears history and keeps habits, Seasons, notes, reflections and settings', () => {
    const d = before()
    expect([after.logs, after.shields, after.challenges]).toEqual([[], [], []])
    expect(after.habits.map((h) => h.id)).toEqual(d.habits.map((h) => h.id))
    expect(after.seasons.map((s) => s.id)).toEqual(['past', 'next'])
    expect([after.notes, after.habitNotes, after.reflections]).toEqual([d.notes, d.habitNotes, d.reflections])
    expect(after.settings.name).toBe('Code')
  })
  it('starts habits today, but not earlier than a habit already waits to start', () => {
    expect(after.habits.map((h) => h.createdAt)).toEqual([TODAY, TODAY, '2027-01-05'])
  })
  it('reads zero: streaks, level, badges, no missed days and nothing to celebrate', () => {
    const h = after.habits[0]
    expect(longestStreak(h, makeCtx(after), TODAY)).toBe(0)
    expect(getHabitMetrics(h, after, TODAY)).toMatchObject({ currentStreak: 0, completed: 0, eligible: 1 })
    expect(levelView(after)).toMatchObject({ level: 0, into: 0 })
    expect(derivedBadges(after, TODAY).earned).toEqual([])
    expect(pendingRewards(after, TODAY)).toEqual({ badges: [], level: null })
  })
  it('counts a Season that ends from then on', () => {
    expect(derivedBadges(after, '2027-02-01').earned.map((b) => b.id)).toContain('first-season')
  })
  it('makes backups that restore, with ended and archived habits', () => {
    expect(parseBackup(serializeBackup(after), TODAY)).toEqual(after)
  })
})
