import { describe, expect, it } from 'vitest'
import { addTask, carryOver, dayTasks, liveTasks, MAX_TASKS } from '../src/domain/plan'
import { planReminders } from '../src/lib/nativePlan'
import { buildPushSnapshot } from '../src/lib/push'
import { emptyData } from '../src/domain/types'

const today = '2026-12-29'

describe('Plan your day', () => {
  it('expires after a day and carries unfinished tasks over', () => {
    const tasks = [{ id: 'a', date: '2026-12-27', title: 'old' }, { id: 'b', date: '2026-12-28', title: 'open', time: '09:00' }, { id: 'c', date: '2026-12-28', title: 'done', done: true }]
    expect(liveTasks(tasks, today).map((t) => t.id)).toEqual(['b', 'c'])
    expect(dayTasks(carryOver(tasks, today), today)).toEqual([{ id: 'b', date: today, title: 'open' }])
  })
  it('stops at the daily limit', () => {
    let tasks = addTask([], today, '  ', 'x')
    for (let i = 0; i < 20; i++) tasks = addTask(tasks, today, `t${i}`, `${i}`)
    expect(tasks).toHaveLength(MAX_TASKS)
  })
  it('reminds once, on its own day only', () => {
    const data = emptyData()
    data.settings = { ...data.settings, remindersOn: true }
    data.tasks = [{ id: 'a', date: today, title: 'Call the bank', time: '09:00', level: 'normal', repeat: 'none', day: 29 }]
    const now = new Date(2026, 11, 29, 8).getTime()
    const sent = planReminders(buildPushSnapshot(data, null, now).prefs, now).filter((p) => p.kind === 'habit')
    expect(sent.map((p) => p.title)).toEqual(['Call the bank'])
  })
})
