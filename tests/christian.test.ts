import { describe, expect, it } from 'vitest'
import { buildFaithHabits, FAITH_HABITS } from '../src/domain/christian'
import { CONFESSIONS } from '../src/domain/confessions'
import { parseBackup, serializeBackup } from '../src/state/backup'
import { emptyData } from '../src/domain/types'

describe('Christian mode', () => {
  let n = 0
  const make = () => `h${n++}`
  it('has 23 confessions, each with a verse', () => {
    expect(CONFESSIONS).toHaveLength(23)
    expect(CONFESSIONS.every((c) => c.verse && c.ref)).toBe(true)
  })
  it('never adds the same habit twice', () => {
    const ids = FAITH_HABITS.map((h) => h.id)
    const first = buildFaithHabits(ids, [], '2026-12-29', make)
    expect(first).toHaveLength(13)
    expect(buildFaithHabits(ids, first, '2026-12-29', make)).toHaveLength(0)
  })
  it('keeps rituals and choices through a backup', () => {
    const data = { ...emptyData(), habits: buildFaithHabits(['confess'], [], '2026-12-29', make) }
    data.settings = { ...data.settings, christian: true, confessionsHidden: ['c1'] }
    const back = parseBackup(serializeBackup(data), '2026-12-29')
    expect(back.habits[0].ritual).toBe('confessions')
    expect(back.settings.confessionsHidden).toEqual(['c1'])
  })
})

it('puts church service on Sundays', () => {
  const [church] = buildFaithHabits(['church'], [], '2026-12-29', () => 'a')
  expect(church.days).toEqual([0])
  expect(church.weeklyTarget).toBeUndefined()
})
