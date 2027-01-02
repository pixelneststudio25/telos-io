import { describe, expect, it } from 'vitest'
import { taskGlance } from '../src/app/today/Glance'
import type { ScheduledTask } from '../src/domain/taskSchedule'

const task = (date: string, over: Partial<ScheduledTask> = {}) => ({ id: date, title: 'x', date, level: 'normal', repeat: 'none', day: 1, ...over }) as ScheduledTask
const today = '2027-01-02'

describe('tasks tile', () => {
  it('counts today and overdue', () => {
    expect(taskGlance([task('2027-01-01'), task(today)], today)).toMatchObject({ big: '2 left', small: '1 overdue', go: 'card' })
  })
  it('says when today is done, free or empty', () => {
    expect(taskGlance([task(today, { done: true })], today).big).toBe('All done')
    expect(taskGlance([task('2027-01-08')], today).go).toBe('upcoming')
    expect(taskGlance([], today).go).toBe('add')
  })
})
