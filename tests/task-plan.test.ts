import { describe, expect, it } from 'vitest'
import { planTasks } from '../src/lib/taskPlan'
import type { ScheduledTask } from '../src/domain/taskSchedule'

const now = new Date('2027-01-01T09:00:00').getTime()
const task = (over: Partial<ScheduledTask>): ScheduledTask => ({ id: 'a', title: 'Rent', date: '2027-03-01', level: 'normal', repeat: 'none', day: 1, ...over })
const s = { hideNames: false }

describe('task alarms', () => {
  it('schedules far ahead at the chosen morning time', () => {
    const [a] = planTasks([task({})], { ...s, taskTime: '07:30' }, now)
    expect(a.at).toBe(new Date('2027-03-01T07:30:00').getTime())
  })
  it('rings urgent six times, even in quiet hours, and stops when done', () => {
    const t = task({ level: 'urgent', time: '23:00' })
    expect(planTasks([t], { ...s, quiet: { from: '22:00', to: '07:00' } }, now)).toHaveLength(6)
    expect(planTasks([{ ...t, done: true }], s, now)).toEqual([])
  })
  it('restarts an urgent series after snooze, unless the task was moved', () => {
    const t = task({ level: 'urgent', date: '2027-01-01', time: '09:00' })
    const held = { a: { until: now + 600_000, due: '2027-01-01 09:00' } }
    expect(planTasks([t], s, now, held)[0].at).toBe(now + 600_000)
    expect(planTasks([{ ...t, date: '2027-01-02' }], s, now, held)[0].at).toBe(new Date('2027-01-02T09:00:00').getTime())
  })
})
