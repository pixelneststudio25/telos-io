import { describe, expect, it } from 'vitest'
import { clock12, defaultReminder, isQuiet, joinClock, snapMinute, splitClock } from '../src/lib/reminders'

describe('reminder clock helpers', () => {
  it('splits and joins 24-hour times', () => {
    expect(splitClock('20:30')).toEqual({ hour: 8, minute: 30, meridiem: 'PM' })
    expect(splitClock('00:05')).toEqual({ hour: 12, minute: 5, meridiem: 'AM' })
    expect(splitClock('12:00')).toEqual({ hour: 12, minute: 0, meridiem: 'PM' })
    for (const t of ['00:00', '07:15', '12:00', '13:45', '23:55']) { const c = splitClock(t); expect(joinClock(c.hour, c.minute, c.meridiem)).toBe(t) }
  })
  it('falls back on unreadable values', () => {
    expect(splitClock('nonsense')).toEqual({ hour: 9, minute: 0, meridiem: 'AM' })
    expect(clock12(undefined)).toBe('')
    expect(clock12('20:00')).toBe('8:00 PM')
  })
  it('snaps minutes to the wheel and wraps at the hour', () => {
    expect(snapMinute(32)).toBe(30)
    expect(snapMinute(58)).toBe(0)
  })
  it('suggests a time from the part of day', () => {
    expect(defaultReminder({ timeOfDay: 'morning' })).toBe('08:00')
    expect(defaultReminder({ timeOfDay: 'evening' })).toBe('20:00')
    expect(defaultReminder({ timeOfDay: 'anytime' })).toBe('09:00')
  })
  it('knows quiet hours, including across midnight', () => {
    const q = { from: '22:00', to: '07:00' }
    expect(isQuiet('23:30', q)).toBe(true)
    expect(isQuiet('06:59', q)).toBe(true)
    expect(isQuiet('07:00', q)).toBe(false)
    expect(isQuiet('12:00', q)).toBe(false)
    expect(isQuiet('13:00', { from: '12:00', to: '14:00' })).toBe(true)
    expect(isQuiet('13:00', undefined)).toBe(false)
  })
})
