import { describe, expect, it } from 'vitest'
import { canSchedule, complete, nextDate, reminders, upcoming, type ScheduledTask } from '../src/domain/taskSchedule'

const task = (over: Partial<ScheduledTask> = {}): ScheduledTask => ({ id: 'a', title: 'Rent', date: '2027-01-31', level: 'normal', repeat: 'monthly', day: 31, ...over })

describe('repeats', () => {
  it('clamps a short month and returns to the 31st afterwards', () => {
    expect(nextDate(task())).toBe('2027-02-28')
    expect(nextDate(task({ date: '2027-02-28' }))).toBe('2027-03-31')
  })
  it('handles the turn of the year and 29 February', () => {
    expect(nextDate(task({ date: '2027-12-31' }))).toBe('2028-01-31')
    expect(nextDate(task({ date: '2028-02-29', day: 29, repeat: 'yearly' }))).toBe('2029-02-28')
  })
  it('creates the next one once, with a stable id', () => {
    const [done, next] = complete(task())
    expect(done.done).toBe(true)
    expect(next).toMatchObject({ id: 'a@2027-02-28', done: false })
    expect(complete(done)).toHaveLength(1)
    expect(complete(next)[1].id).toBe('a@2027-03-31')
  })
})

describe('reminders and lists', () => {
  it('warns the evening before for important tasks', () => {
    const [eve, due] = reminders(task({ level: 'important' }))
    expect([eve.getDate(), eve.getHours(), due.getDate(), due.getHours()]).toEqual([30, 18, 31, 8])
  })
  it('repeats urgent reminders six times, five minutes apart', () => {
    const all = reminders(task({ level: 'urgent', time: '09:00' }))
    expect(all).toHaveLength(6)
    expect(all[5].getTime() - all[0].getTime()).toBe(25 * 60_000)
  })
  it('allows a year ahead and keeps overdue tasks first', () => {
    expect(canSchedule('2028-01-01', '2027-01-01')).toBe(true)
    expect(canSchedule('2028-02-01', '2027-01-01')).toBe(false)
    expect(upcoming([task({ id: 'b', date: '2027-03-01' }), task({ id: 'c', date: '2026-12-01' })]).map((t) => t.id)).toEqual(['c', 'b'])
  })
})
