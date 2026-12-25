import { describe, expect, it } from 'vitest'
import { combine } from '../src/domain/firstMerge'
import { fromItems, toItems } from '../src/domain/syncRecords'
import { emptyData } from '../src/domain/types'
import { parseBackup, serializeBackup } from '../src/state/backup'
import { dataWith, habit } from './helpers'

describe('combine', () => {
  const side = (id: string) => dataWith({
    habits: [habit({ id })],
    notes: [{ date: '2026-12-01', text: id }],
    challenges: [{ id: `c-${id}`, name: id, length: 7, habitIds: [id], startsAt: '2026-12-01' }],
  })
  it('keeps both notes, one running challenge and a backup that still restores', () => {
    const out = fromItems(combine(toItems(side('p')), toItems(side('a')), new Set(), '2026-12-25'), emptyData())
    expect(out.notes[0].text).toBe('a\n\np')
    expect(out.challenges.filter((c) => !c.endedAt).map((c) => c.id)).toEqual(['c-a'])
    expect(out.habits.map((h) => h.id)).toEqual(['a', 'p'])
    expect(() => parseBackup(serializeBackup(out), '2026-12-25')).not.toThrow()
  })
  it('keeps a delete made on another device', () => {
    const out = combine(toItems(side('p')), toItems(emptyData()), new Set(['habit/p']), '2026-12-25')
    expect(out.has('habit/p')).toBe(false)
  })
})
