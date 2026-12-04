import { accessOf, bestStreak, blockOfHour, buildDay, clock, completion, finalize, formatReminder, groupRows, isEmptyLog, makeCtx, orderRows, shieldsLeft, timerSeconds } from '../src/domain/today'
import { emptyData, type Data } from '../src/domain/types'
import { sampleData } from '../src/state/samples'
import { D, habit, item } from './helpers'

const data = (p: Partial<Data> = {}): Data => ({ ...emptyData(), ...p })
const view = (d: Data, key = D.fri, today = D.fri) => buildDay(d, key, today, makeCtx(d))

describe('buildDay', () => {
  it('counts only habits that are scheduled, open or done', () => {
    const d = data({ habits: [habit({ id: 'a' }), habit({ id: 'b', days: [1] }), habit({ id: 'c', order: 2 })], logs: [{ habitId: 'a', date: D.fri, done: true }] })
    const v = view(d)
    expect(v.rows.map((r) => r.habit.id)).toEqual(['a', 'c'])
    expect(v.total).toBe(2)
    expect(v.done).toBe(1)
  })
  it('keeps skipped and shielded rows out of the total', () => {
    const d = data({
      habits: [habit({ id: 'a' }), habit({ id: 'b' }), habit({ id: 'c' })],
      logs: [{ habitId: 'a', date: D.fri, done: false, skipped: true }],
      shields: [{ habitId: 'b', date: D.fri }],
    })
    const v = view(d)
    expect(v.rows.map((r) => r.state)).toEqual(['skipped', 'shielded', 'open'])
    expect(v.total).toBe(1)
  })
  it('treats a weekly-target habit that already met its week as resting', () => {
    const w = habit({ id: 'w', weeklyTarget: 2 })
    const d = data({ habits: [w], logs: [{ habitId: 'w', date: D.mon, done: true }, { habitId: 'w', date: D.tue, done: true }] })
    expect(view(d).rows[0].state).toBe('rest')
    expect(view(d).total).toBe(0)
    expect(view(d, D.tue).rows[0].state).toBe('done')
  })
  it('is empty while paused', () => {
    const d = data({ habits: [habit()] })
    d.settings.pause = { from: D.thu }
    const v = view(d)
    expect(v.paused).toBe(true)
    expect(v.rows).toEqual([])
  })
  it('shows only that weekday’s checklist items and completes when they are all ticked', () => {
    const h = habit({ id: 'c', type: 'checklist', daysMode: 'derived', items: [item('a'), item('b', [1]), item('c', [5])] })
    const d = data({ habits: [h], logs: [{ habitId: 'c', date: D.fri, done: false, items: ['a'] }] })
    const row = view(d, D.fri).rows[0]
    expect(row.items.map((i) => i.id)).toEqual(['a', 'c'])
    expect(row.checked).toEqual(['a'])
    expect(row.state).toBe('open')
    const d2 = data({ habits: [h], logs: [{ habitId: 'c', date: D.fri, done: true, items: ['a', 'c'] }] })
    expect(view(d2).rows[0].state).toBe('done')
  })
  it('reports the longest running daily streak', () => {
    const logs = [D.wed, D.thu].map((date) => ({ habitId: 'a', date, done: true }))
    const d = data({ habits: [habit({ id: 'a' }), habit({ id: 'b' })], logs: [...logs, { habitId: 'b', date: D.thu, done: true }] })
    expect(bestStreak(view(d).rows)).toBe(2)
  })
})

describe('grouping and order', () => {
  const rows = (...hs: ReturnType<typeof habit>[]) => view(data({ habits: hs })).rows
  it('orders by reminder time, then time block, then the user’s order', () => {
    const r = rows(
      habit({ id: 'late', order: 0, timeOfDay: 'evening' }),
      habit({ id: 'early', order: 1, timeOfDay: 'morning' }),
      habit({ id: 'timed', order: 2, timeOfDay: 'evening', reminder: '06:30' }),
      habit({ id: 'any', order: 3, timeOfDay: 'anytime' }),
    )
    expect(orderRows(r).map((x) => x.habit.id)).toEqual(['timed', 'early', 'late', 'any'])
  })
  it('puts the current block, anytime and overdue habits in Now, the rest in Later, finished in Done', () => {
    const r = rows(
      habit({ id: 'm', timeOfDay: 'morning' }), habit({ id: 'a', timeOfDay: 'afternoon', order: 1 }),
      habit({ id: 'e', timeOfDay: 'evening', order: 2 }), habit({ id: 'x', timeOfDay: 'anytime', order: 3 }),
    )
    const g = groupRows(r, 'afternoon')
    expect(g.now.map((x) => x.habit.id).sort()).toEqual(['a', 'm', 'x'])
    expect(g.later).toEqual([{ block: 'evening', rows: [expect.objectContaining({ habit: expect.objectContaining({ id: 'e' }) })] }])
    expect(g.done).toEqual([])
  })
  it('keeps a just-finished row in place until it is settled', () => {
    const d = data({ habits: [habit({ id: 'a' }), habit({ id: 'b', order: 1 })], logs: [{ habitId: 'a', date: D.fri, done: true }] })
    const r = view(d).rows
    expect(groupRows(r, 'morning', () => false).done).toHaveLength(0)
    expect(groupRows(r, 'morning', () => true).done.map((x) => x.habit.id)).toEqual(['a'])
  })
  it('maps hours to blocks', () => {
    expect([5, 11, 12, 16, 17, 23].map(blockOfHour)).toEqual(['morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening'])
  })
})

describe('days, shields and completion', () => {
  it('allows editing today and the last seven days only', () => {
    expect(accessOf(D.fri, D.fri)).toBe('editable')
    expect(accessOf('2026-11-27', D.fri)).toBe('editable')
    expect(accessOf('2026-11-26', D.fri)).toBe('locked')
    expect(accessOf(D.sat, D.fri)).toBe('future')
  })
  it('gives two shields a month', () => {
    const d = data({ shields: [{ habitId: 'a', date: '2026-12-01' }] })
    expect(shieldsLeft(d, D.fri)).toBe(1)
    d.shields.push({ habitId: 'b', date: '2026-12-02' })
    expect(shieldsLeft(d, D.fri)).toBe(0)
    expect(shieldsLeft(d, '2026-11-20')).toBe(2)
  })
  it('returns null completion for an empty day and a fraction otherwise', () => {
    const d = data({ habits: [habit({ id: 'a' }), habit({ id: 'b' })], logs: [{ habitId: 'a', date: D.fri, done: true }] })
    expect(completion(d, D.fri, D.fri, makeCtx(d))).toBe(0.5)
    expect(completion(data(), D.fri, D.fri, makeCtx(data()))).toBeNull()
  })
})

describe('logs and timers', () => {
  it('derives done for count, timer and checklist habits', () => {
    expect(finalize(habit({ type: 'count', goal: 3 }), { habitId: 'h1', date: D.fri, done: false, value: 3 }, D.fri).done).toBe(true)
    expect(finalize(habit({ type: 'count', goal: 3 }), { habitId: 'h1', date: D.fri, done: true, value: 2 }, D.fri).done).toBe(false)
    expect(finalize(habit({ type: 'timer', minutes: 1 }), { habitId: 'h1', date: D.fri, done: false, seconds: 60 }, D.fri).done).toBe(true)
    expect(finalize(habit({ type: 'checklist', items: [item('a')] }), { habitId: 'h1', date: D.fri, done: false, items: ['a'] }, D.fri).done).toBe(true)
  })
  it('treats a log with nothing in it as empty', () => {
    expect(isEmptyLog({ habitId: 'a', date: D.fri, done: false })).toBe(true)
    expect(isEmptyLog({ habitId: 'a', date: D.fri, done: false, value: 0, items: [] })).toBe(true)
    expect(isEmptyLog({ habitId: 'a', date: D.fri, done: false, skipped: true })).toBe(false)
  })
  it('adds elapsed time to the saved seconds from the start timestamp', () => {
    const t = { habitId: 'a', date: D.fri, startedAt: 1_000_000 }
    expect(timerSeconds({ habitId: 'a', date: D.fri, done: false, seconds: 60 }, t, 'a', D.fri, 1_090_000)).toBe(150)
    expect(timerSeconds(undefined, t, 'a', D.fri, 900_000)).toBe(0)
    expect(timerSeconds(undefined, t, 'b', D.fri, 1_090_000)).toBe(0)
  })
  it('formats clocks and reminder times', () => {
    expect(clock(0)).toBe('0:00'); expect(clock(65)).toBe('1:05'); expect(clock(1500)).toBe('25:00')
    expect(formatReminder('07:00')).toBe('7:00 AM'); expect(formatReminder('00:15')).toBe('12:15 AM'); expect(formatReminder('20:30')).toBe('8:30 PM')
    expect(formatReminder(undefined)).toBeUndefined()
  })
})

describe('sample data', () => {
  it('leaves Read and Journal open yesterday and keeps streaks running', () => {
    const d = sampleData('full', D.fri)
    const v = buildDay(d, D.thu, D.fri, makeCtx(d))
    expect(v.rows.filter((r) => r.state === 'open').map((r) => r.habit.id).sort()).toEqual(['journal', 'read'])
    expect(bestStreak(buildDay(d, D.fri, D.fri, makeCtx(d)).rows)).toBeGreaterThanOrEqual(10)
  })
  it('the short set has four habits and no season', () => {
    const d = sampleData('short', D.fri)
    expect(d.habits).toHaveLength(4)
    expect(d.habitNotes).toEqual([])
    expect(d.seasons).toHaveLength(0)
  })
})
