import { buildCsv, buildReflectionsCsv } from '../src/lib/csv'
import type { Reflection } from '../src/domain/types'
import { dataWith, habit } from './helpers'

const r = (p: Partial<Reflection> = {}): Reflection => ({ id: 'r1', date: '2026-12-02', promptId: 'day-helped', chips: ['plan', 'rest'], text: 'Planned ahead, then slept well.', createdAt: '2026-12-02T20:00:00.000Z', updatedAt: '2026-12-02T20:00:00.000Z', ...p })
const lines = (reflections: Reflection[]) => buildReflectionsCsv(dataWith({ reflections })).split('\r\n')

describe('reflections csv', () => {
  it('writes a header and one row each, with chip labels and the prompt title', () => {
    expect(lines([r()])).toEqual(['date,prompt,chips,text', '2026-12-02,What helped you today?,Planned ahead; Good rest,"Planned ahead, then slept well."', ''])
  })
  it('lists oldest first, then by time written', () => {
    const rows = lines([r({ id: 'c', date: '2026-12-05', text: 'C' }), r({ id: 'b', date: '2026-12-02', createdAt: '2026-12-02T21:00:00.000Z', text: 'B' }), r({ id: 'a', date: '2026-12-02', text: 'A' })])
    expect(rows.slice(1, 4).map((x) => x.split(',').pop())).toEqual(['A', 'B', 'C'])
  })
  it('leaves out deleted reflections', () => {
    expect(lines([r({ id: 'gone', text: '', chips: [], deletedAt: '2026-12-03T08:00:00.000Z' }), r({ id: 'keep', text: 'Kept' })]).filter(Boolean)).toHaveLength(2)
  })
  it('quotes line breaks and quotes, and defuses a leading formula character', () => {
    const rows = buildReflectionsCsv(dataWith({ reflections: [r({ text: '=SUM(A1)' }), r({ id: 'q', text: 'She said "go"\nand I did', createdAt: '2026-12-02T22:00:00.000Z' })] }))
    expect(rows).toContain(",'=SUM(A1)\r\n")
    expect(rows).toContain('"She said ""go""\nand I did"')
  })
  it('names an unknown prompt "Reflection" and keeps an unknown chip id as it is', () => {
    expect(lines([r({ promptId: 'from-the-future', chips: ['mystery'] })])[1]).toBe('2026-12-02,Reflection,mystery,"Planned ahead, then slept well."')
  })
  it('an empty export is just the header, and the habit csv is unchanged by reflections', () => {
    expect(lines([])).toEqual(['date,prompt,chips,text', ''])
    const base = dataWith({ habits: [habit({ id: 'a' })], logs: [{ habitId: 'a', date: '2026-12-02', done: true }] })
    expect(buildCsv({ ...base, reflections: [r()] })).toBe(buildCsv(base))
  })
})
