import { migrateLegacy } from '../src/state/migrate'

const today = '2026-12-03'
const legacy = {
  v: 1, name: 'Daniel', weekStart: 1,
  habits: [
    { id: 'a', name: 'Morning "prayer"', days: [0, 1, 2, 3, 4, 5, 6], goal: 1, tod: 'morning', remind: '06:00', archived: false },
    { id: 'b', name: 'Drink water', days: [1, 2], goal: 8, tod: 'anytime', createdAt: '2026-11-10', end: '2026-12-31', archived: true },
  ],
  logs: { a: { '2026-11-20': 1, '2026-11-21': 1 }, b: { '2026-11-22': 8, '2026-11-23': 3 } },
  shields: { a: { '2026-11-22': 1 } },
}

describe('migrateLegacy', () => {
  const d = migrateLegacy(legacy, today)
  it('backfills createdAt from the earliest log, or keeps the stored one', () => {
    expect(d.habits.find((h) => h.id === 'a')!.createdAt).toBe('2026-11-20')
    expect(d.habits.find((h) => h.id === 'b')!.createdAt).toBe('2026-11-10')
  })
  it('uses today when a habit has no logs and no date', () => {
    expect(migrateLegacy({ habits: [{ id: 'z', name: 'New', days: [1], goal: 1 }] }, today).habits[0].createdAt).toBe(today)
  })
  it('maps goal, time of day, reminder, end and archive', () => {
    const b = d.habits.find((h) => h.id === 'b')!
    expect(b.type).toBe('count'); expect(b.goal).toBe(8); expect(b.endsAt).toBe('2026-12-31'); expect(b.archivedAt).toBe(today)
    const a = d.habits.find((h) => h.id === 'a')!
    expect(a.timeOfDay).toBe('morning'); expect(a.reminder).toBe('06:00'); expect(a.name).toBe('Morning "prayer"')
  })
  it('converts counts to logs', () => {
    expect(d.logs.filter((l) => l.habitId === 'b')).toEqual([
      { habitId: 'b', date: '2026-11-22', done: true, value: 8 },
      { habitId: 'b', date: '2026-11-23', done: false, value: 3 },
    ])
  })
  it('keeps shields and settings', () => {
    expect(d.shields).toEqual([{ habitId: 'a', date: '2026-11-22' }])
    expect(d.settings.name).toBe('Daniel')
  })
  it('never throws on damaged input', () => {
    for (const bad of [null, 5, 'x', [], { habits: 'no' }, { habits: [null, 3, { name: 4 }] }]) expect(() => migrateLegacy(bad, today)).not.toThrow()
    expect(migrateLegacy(null, today).habits).toEqual([])
  })
})
