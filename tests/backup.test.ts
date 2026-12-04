import { BackupError, NOT_A_BACKUP, parseBackup, serializeBackup, summarize } from '../src/state/backup'
import { defaultSettings, type Data } from '../src/domain/types'
import { habit, item } from './helpers'

const full = (): Data => ({
  habits: [
    habit({ id: 'a', name: 'Say "hi" <b>', type: 'checklist', daysMode: 'derived', items: [item('i1', [1, 3], { archivedAt: '2026-12-01' })], intention: 'Start calm', cue: 'After coffee' }),
    habit({ id: 'b', type: 'count', goal: 8, weeklyTarget: 3, seasonId: 's1', allowedMisses: 2, order: 1 }),
  ],
  logs: [{ habitId: 'a', date: '2026-12-02', done: false, items: ['i1'] }, { habitId: 'b', date: '2026-12-02', done: true, value: 8, skipped: false }],
  notes: [{ date: '2026-12-02', text: 'Good day' }],
  habitNotes: [{ id: 'jn1', habitId: 'a', date: '2026-12-02', text: 'Kept my promise', createdAt: '2026-12-02T08:00:00.000Z', updatedAt: '2026-12-02T08:00:00.000Z' }],
  seasons: [{ id: 's1', name: '30-day sprint', startsAt: '2026-12-01', endsAt: '2026-12-30', habitIds: ['b'] }],
  shields: [{ habitId: 'a', date: '2026-12-01' }],
  settings: { ...defaultSettings(), name: 'Daniel', theme: 'dark', pause: { from: '2026-12-10', to: '2026-12-12' } },
})

describe('backup', () => {
  it('round-trips every field without loss', () => {
    expect(parseBackup(serializeBackup(full()), '2026-12-03')).toEqual(full())
  })
  it('rejects non-JSON and foreign files and says why in plain words', () => {
    for (const bad of ['not json', '{}', '[]', '{"app":"other"}', '{"app":"telos","version":2,"data":{}}']) {
      expect(() => parseBackup(bad, '2026-12-03')).toThrow(BackupError)
    }
    expect(() => parseBackup('nope', '2026-12-03')).toThrow(NOT_A_BACKUP)
  })
  it('exports the v3 envelope and preserves HabitNotes and temporary Season fields', () => {
    const raw = JSON.parse(serializeBackup({ ...full(), habits: [{ ...full().habits[0], archiveAtSeasonEnd: true, seasonAutoArchive: { seasonId: 's1', date: '2026-12-31' } }] }))
    expect(raw.version).toBe(3)
    const back = parseBackup(JSON.stringify(raw), '2026-12-03')
    expect(back.habitNotes).toEqual(full().habitNotes)
    expect(back.habits[0]).toMatchObject({ archiveAtSeasonEnd: true, seasonAutoArchive: { seasonId: 's1', date: '2026-12-31' } })
  })
  it('imports v2 backups and defaults HabitNotes to an empty array', () => {
    const v2 = { ...full(), habitNotes: undefined } as unknown as Record<string, unknown>
    const envelope = { app: 'telos', version: 2, exportedAt: '2026-12-03T00:00:00.000Z', data: v2 }
    const back = parseBackup(JSON.stringify(envelope), '2026-12-03')
    expect(back.habitNotes).toEqual([])
    expect(back.notes).toEqual(full().notes)
  })
  it('imports a pre-redesign file', () => {
    const old = JSON.stringify({ v: 1, habits: [{ id: 'x', name: 'Walk', days: [1], goal: 1 }], logs: { x: { '2026-12-01': 1 } } })
    const d = parseBackup(old, '2026-12-03')
    expect(d.habits[0].createdAt).toBe('2026-12-01')
    expect(d.logs).toHaveLength(1)
  })
  it('summarizes for the confirm sheet', () => {
    expect(summarize(full())).toEqual({ habits: 2, days: 1 })
  })
})
