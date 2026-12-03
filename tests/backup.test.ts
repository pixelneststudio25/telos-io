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
