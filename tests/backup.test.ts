import { BackupError, NOT_A_BACKUP, parseBackup, serializeBackup, summarize } from '../src/state/backup'
import { defaultSettings, type Data } from '../src/domain/types'
import { challenge, habit, item } from './helpers'

const full = (): Data => ({
  habits: [
    habit({ id: 'a', name: 'Say "hi" <b>', type: 'checklist', daysMode: 'derived', items: [item('i1', [1, 3], { archivedAt: '2026-12-01' })], intention: 'Start calm', cue: 'After coffee' }),
    habit({ id: 'b', type: 'count', goal: 8, weeklyTarget: 3, seasonId: 's1', allowedMisses: 2, order: 1 }),
  ],
  logs: [{ habitId: 'a', date: '2026-12-02', done: false, items: ['i1'] }, { habitId: 'b', date: '2026-12-02', done: true, value: 8, skipped: false }],
  notes: [{ date: '2026-12-02', text: 'Good day' }],
  habitNotes: [{ id: 'jn1', habitId: 'a', date: '2026-12-02', text: 'Kept my promise', createdAt: '2026-12-02T08:00:00.000Z', updatedAt: '2026-12-02T08:00:00.000Z' }],
  reflections: [{ id: 'rf1', date: '2026-12-02', promptId: 'day-helped', chips: ['plan'], text: 'A small start helped.', createdAt: '2026-12-02T20:00:00.000Z', updatedAt: '2026-12-02T20:00:00.000Z' }],
  seasons: [{ id: 's1', name: '30-day sprint', startsAt: '2026-12-01', endsAt: '2026-12-30', habitIds: ['b'] }],
  challenges: [
    challenge({ id: 'c-done', name: 'Seven days', length: 7, habitIds: ['a', 'b'], startsAt: '2026-11-01', intention: 'Show up', completedAt: '2026-11-08', closeoutSeenAt: '2026-11-09' }),
    challenge({ id: 'c-ended', length: 30, habitIds: ['a'], startsAt: '2026-11-10', endedAt: '2026-11-14', endReason: 'missed' }),
    challenge({ id: 'c-open', length: 66, habitIds: ['b'], startsAt: '2026-12-02' }),
  ],
  shields: [{ habitId: 'a', date: '2026-12-01' }],
  settings: { ...defaultSettings(), name: 'Daniel', theme: 'dark', pause: { from: '2026-12-10', to: '2026-12-12' }, rewards: { badgesSeen: ['first-perfect-day'], levelSeen: 1 } },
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
  it('exports the v4 envelope and preserves HabitNotes and temporary Season fields', () => {
    const raw = JSON.parse(serializeBackup({ ...full(), habits: [{ ...full().habits[0], archiveAtSeasonEnd: true, seasonAutoArchive: { seasonId: 's1', date: '2026-12-31' } }, full().habits[1]] }))
    expect(raw.version).toBe(7)
    const back = parseBackup(JSON.stringify(raw), '2026-12-03')
    expect(back.habitNotes).toEqual(full().habitNotes)
    expect(back.habits[0]).toMatchObject({ archiveAtSeasonEnd: true, seasonAutoArchive: { seasonId: 's1', date: '2026-12-31' } })
  })
  it('imports a v3 backup in the v4 shape with no challenges', () => {
    const { challenges: _omit, ...v3data } = full()
    void _omit
    const back = parseBackup(JSON.stringify({ app: 'telos', version: 3, exportedAt: '2026-12-03T00:00:00.000Z', data: v3data }), '2026-12-03')
    expect(back.challenges).toEqual([])
    expect(back.habitNotes).toEqual(full().habitNotes)
    expect(back.seasons).toEqual(full().seasons)
    expect(parseBackup(serializeBackup(back), '2026-12-03')).toEqual(back)
  })
  it('round-trips every optional challenge field losslessly', () => {
    const back = parseBackup(serializeBackup(full()), '2026-12-03')
    expect(back.challenges).toEqual(full().challenges)
    expect(back.challenges[0]).toMatchObject({ intention: 'Show up', completedAt: '2026-11-08', closeoutSeenAt: '2026-11-09' })
    expect(back.challenges[1]).toMatchObject({ endedAt: '2026-11-14', endReason: 'missed' })
  })
  it('rejects a bad v4 challenge file and gives nothing back', () => {
    const bad = (mutate: (d: Data) => void) => { const d = full(); mutate(d); return () => parseBackup(serializeBackup(d), '2026-12-03') }
    expect(bad((d) => { d.challenges[0].length = 10 as 7 })).toThrow(BackupError)
    expect(bad((d) => { d.challenges[0].startsAt = 'soon' })).toThrow(BackupError)
    expect(bad((d) => { d.challenges[1].endReason = undefined })).toThrow(BackupError)
    expect(bad((d) => { d.challenges[0].endedAt = '2026-11-09'; d.challenges[0].endReason = 'stopped' })).toThrow(BackupError)
    expect(bad((d) => { d.challenges[2].habitIds = ['ghost'] })).toThrow(BackupError) // an open challenge must point at habits that exist
    expect(bad((d) => { d.challenges[1].habitIds = [] })).toThrow(BackupError)
    expect(bad((d) => { d.challenges[1].id = 'c-done' })).toThrow(BackupError)
    expect(bad((d) => { d.challenges.push(challenge({ id: 'second-open', habitIds: ['a'], startsAt: '2026-12-03' })) })).toThrow(BackupError)
    const missing = JSON.parse(serializeBackup(full())); delete missing.data.challenges
    expect(() => parseBackup(JSON.stringify(missing), '2026-12-03')).toThrow(BackupError)
  })
  it('accepts a finished challenge that names a habit deleted later, and keeps it as it was', () => {
    const d = full(); d.challenges[1].habitIds = ['ghost', ...d.challenges[1].habitIds]
    const back = parseBackup(serializeBackup(d), '2026-12-03')
    expect(back.challenges[1].habitIds[0]).toBe('ghost')
    expect(back.challenges[1]).toMatchObject({ endedAt: '2026-11-14', endReason: 'missed' })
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

  describe('v5 settings', () => {
    const everySetting = (): Data => ({
      ...full(),
      settings: {
        ...defaultSettings(), name: 'Daniel', weekStart: 0, theme: 'light', reward: 'quiet', addSide: 'left', haptics: false, sound: true,
        pause: { from: '2026-12-10' }, remindersOn: true, summaryTime: '21:30', quiet: { from: '22:00', to: '06:30' }, recapDay: 5, recapTime: '09:15',
        timerAlert: true, hideNames: true, lastBackupAt: '2026-12-05T08:00:00.000Z',
      },
    })

    it('keeps every setting through a round trip', () => {
      const back = parseBackup(serializeBackup(everySetting()), '2026-12-05')
      expect(back.settings).toEqual(everySetting().settings)
    })

    it('fills the new settings with defaults when an older backup is restored', () => {
      const v4 = { app: 'telos', version: 4, exportedAt: '2026-12-03T00:00:00.000Z', data: { ...full(), settings: { name: 'Old', weekStart: 1, theme: 'device', reward: 'balanced', addSide: 'right', haptics: true, sound: false } } }
      const back = parseBackup(JSON.stringify(v4), '2026-12-05')
      expect(back.settings).toEqual({ ...defaultSettings(), name: 'Old', onboarded: true })
    })

    it('rejects a malformed clock time or recap day', () => {
      const bad = (patch: object) => JSON.stringify({ ...JSON.parse(serializeBackup(full())), data: { ...full(), settings: { ...full().settings, ...patch } } })
      for (const patch of [{ summaryTime: '25:00' }, { summaryTime: '8pm' }, { quiet: { from: '22:00', to: '6:30' } }, { recapDay: 7 }]) {
        expect(() => parseBackup(bad(patch), '2026-12-05')).toThrow(BackupError)
      }
    })
  })
})

describe('v6 settings (Pass 8)', () => {
  const withSetup = (): Data => ({ ...full(), settings: { ...defaultSettings(), name: 'Ada', onboarded: true, intention: 'Be steady' } })
  const envelope = (version: number, d: Data) => JSON.stringify({ app: 'telos', version, exportedAt: '2026-12-06T00:00:00.000Z', data: d })

  it('writes v6 and keeps onboarded and intention through a round trip', () => {
    expect(JSON.parse(serializeBackup(withSetup())).version).toBe(7)
    expect(parseBackup(serializeBackup(withSetup()), '2026-12-06').settings).toEqual(withSetup().settings)
  })
  it('keeps onboarded false and an absent flag exactly as saved in v6', () => {
    const notYet: Data = { ...full(), settings: { ...defaultSettings(), onboarded: false } }
    expect(parseBackup(serializeBackup(notYet), '2026-12-06').settings.onboarded).toBe(false)
    expect(parseBackup(serializeBackup(full()), '2026-12-06').settings.onboarded).toBeUndefined()
  })
  it('treats a v4 or v5 file as someone already set up', () => {
    for (const v of [4, 5]) expect(parseBackup(envelope(v, full()), '2026-12-06').settings.onboarded).toBe(true)
  })
  it('treats v3, v2 and pre-redesign files as already set up', () => {
    const { challenges: _c, ...v3 } = full()
    expect(parseBackup(envelope(3, v3 as unknown as Data), '2026-12-06').settings.onboarded).toBe(true)
    const { challenges: _c2, habitNotes: _h, ...v2 } = full()
    expect(parseBackup(envelope(2, v2 as unknown as Data), '2026-12-06').settings.onboarded).toBe(true)
  })
  it('rejects an over-long intention', () => {
    const bad: Data = { ...full(), settings: { ...defaultSettings(), intention: 'x'.repeat(201) } }
    expect(() => parseBackup(serializeBackup(bad), '2026-12-06')).toThrow(BackupError)
  })
})
