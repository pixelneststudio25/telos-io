import { BackupError, parseBackup, serializeBackup, BACKUP_VERSION } from '../src/state/backup'
import type { Reflection } from '../src/domain/types'
import { dataWith, habit } from './helpers'

const r = (p: Partial<Reflection> = {}): Reflection => ({ id: 'r1', date: '2026-12-02', promptId: 'day-helped', chips: ['plan'], text: 'A small start helped.', createdAt: '2026-12-02T20:00:00.000Z', updatedAt: '2026-12-02T20:00:00.000Z', ...p })
const base = (reflections: Reflection[] = [r()]) => dataWith({ habits: [habit({ id: 'a' })], reflections })
/** The file as an older or newer app would have written it. */
const file = (version: number, d = base()) => {
  const o = JSON.parse(serializeBackup(d)); o.version = version
  if (version < 7) delete o.data.reflections
  if (version < 4) delete o.data.challenges
  return JSON.stringify(o)
}

describe('backup v7 and reflections', () => {
  it('is version 7', () => { expect(BACKUP_VERSION).toBe(7); expect(JSON.parse(serializeBackup(base())).version).toBe(7) })
  it('round-trips reflections exactly, including a deleted one with its words cleared', () => {
    const gone = r({ id: 'r2', text: '', chips: [], deletedAt: '2026-12-03T08:00:00.000Z', updatedAt: '2026-12-03T08:00:00.000Z' })
    const back = parseBackup(serializeBackup(base([r(), gone])), '2026-12-10')
    expect(back.reflections).toEqual([r(), gone])
  })
  it('accepts a prompt id from a newer app and keeps it', () => {
    expect(parseBackup(serializeBackup(base([r({ promptId: 'from-the-future' })])), '2026-12-10').reflections[0].promptId).toBe('from-the-future')
  })
  it('rejects an answer over 500 characters, an empty prompt id and a bad date', () => {
    for (const bad of [r({ text: 'x'.repeat(501) }), r({ promptId: '' }), r({ date: 'yesterday' })])
      expect(() => parseBackup(serializeBackup(base([bad])), '2026-12-10')).toThrow(BackupError)
  })
  it('accepts exactly 500 characters', () => {
    expect(parseBackup(serializeBackup(base([r({ text: 'x'.repeat(500) })])), '2026-12-10').reflections[0].text).toHaveLength(500)
  })
  it('a v7 file with no reflections key restores with none', () => {
    const o = JSON.parse(serializeBackup(base())); delete o.data.reflections
    expect(parseBackup(JSON.stringify(o), '2026-12-10').reflections).toEqual([])
  })
  it('a v6 file still restores, with no reflections, and is not pushed through setup again', () => {
    const d = parseBackup(file(6), '2026-12-10')
    expect(d.reflections).toEqual([])
    expect(d.habits.map((h) => h.id)).toEqual(['a'])
    expect(d.settings.onboarded).toBe(base().settings.onboarded)
  })
  it('v5 and v4 files still restore with no reflections, and count as onboarded', () => {
    for (const v of [5, 4]) {
      const d = parseBackup(file(v), '2026-12-10')
      expect(d.reflections, `v${v}`).toEqual([])
      expect(d.settings.onboarded, `v${v}`).toBe(true)
    }
  })
  it('a deleted reflection leaves no words in the file', () => {
    const gone = r({ text: '', chips: [], deletedAt: '2026-12-03T08:00:00.000Z' })
    expect(serializeBackup(base([gone]))).not.toContain('A small start helped')
  })
})
