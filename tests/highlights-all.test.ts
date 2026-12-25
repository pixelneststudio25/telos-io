import { describe, expect, it } from 'vitest'
import { recapHighlight } from '../src/domain/highlights'
import { dataWith, doneLogs, habit, span } from './helpers'

// 2026-12-07 is a Monday. The week 7 to 13 December is complete and fully done.
const week = dataWith({ habits: [habit({ id: 'a', name: 'Water' })], logs: doneLogs('a', ...span('2026-12-07', '2026-12-13')) })

describe('the week recap on the Highlights screen', () => {
  it('is offered by Today only on Monday to Wednesday', () => {
    expect(recapHighlight(week, '2026-12-14')).not.toBeNull()
    expect(recapHighlight(week, '2026-12-16')).not.toBeNull()
    expect(recapHighlight(week, '2026-12-17')).toBeNull()
    expect(recapHighlight(week, '2026-12-20')).toBeNull()
  })
  it('stays available all week with the always option', () => {
    for (const day of ['2026-12-14', '2026-12-17', '2026-12-20']) {
      const r = recapHighlight(week, day, undefined, { always: true })
      expect(r?.week.from).toBe('2026-12-07')
      expect(r?.week.to).toBe('2026-12-13')
    }
  })
  it('still returns nothing when there are no habits to score, even with always', () => {
    expect(recapHighlight(dataWith(), '2026-12-17', undefined, { always: true })).toBeNull()
  })
  it('does not change what the option-less call returns', () => {
    expect(recapHighlight(week, '2026-12-17', undefined, {})).toBeNull()
  })
})
