import { accessOf, bestStreak, buildDay, clock, completion, effectiveHour, finalize, formatReminder, isEmptyLog, isOverdue, makeCtx, scheduledHour, sectionOf, sectionRows, shieldsLeft, snoozeHour, timerSeconds } from '../src/domain/today'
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
  const snoozed = (h: ReturnType<typeof habit>, to: number) => view(data({ habits: [h], logs: [{ habitId: h.id, date: D.fri, done: false, snoozedTo: to }] })).rows[0]

  it('schedules by reminder hour, else the start of the time block, else anytime', () => {
    expect(scheduledHour(habit({ reminder: '20:30' }))).toBe(20)
    expect(scheduledHour(habit({ timeOfDay: 'morning' }))).toBe(8)
    expect(scheduledHour(habit({ timeOfDay: 'evening' }))).toBe(19)
    expect(scheduledHour(habit({ timeOfDay: 'anytime' }))).toBeNull()
  })
  it('puts anytime and habits due within two hours in Now, later ones in Later, finished in Done', () => {
    const r = rows(
      habit({ id: 'any', timeOfDay: 'anytime' }), habit({ id: 'soon', order: 1, reminder: '11:00' }),
      habit({ id: 'edge', order: 2, reminder: '12:30' }), habit({ id: 'late', order: 3, timeOfDay: 'evening' }),
    )
    const s = sectionRows(r, 10, true)
    expect(s.now.map((x) => x.habit.id)).toEqual(['soon', 'edge', 'any'])
    expect(s.later.map((x) => x.habit.id)).toEqual(['late'])
    expect(sectionRows(r, 11, true).now.map((x) => x.habit.id)).toContain('edge')
    expect(sectionOf(r[0], 10, true)).toBe('now')
  })
  it('lists timed habits before anytime ones, and the hero is the first open Now row', () => {
    const r = rows(habit({ id: 'any', timeOfDay: 'anytime' }), habit({ id: 'timed', order: 1, reminder: '09:00' }))
    const s = sectionRows(r, 9, true)
    expect(s.now.map((x) => x.habit.id)).toEqual(['timed', 'any'])
    expect(s.hero?.habit.id).toBe('timed')
  })
  it('has no hero when Now is empty, and never makes a done habit the hero', () => {
    expect(sectionRows(rows(habit({ timeOfDay: 'evening' })), 6, true).hero).toBeUndefined()
    const d = data({ habits: [habit({ id: 'a' })], logs: [{ habitId: 'a', date: D.fri, done: true }] })
    expect(sectionRows(view(d).rows, 9, true).hero).toBeUndefined()
  })
  it('never uses Later on a past day, and has no hero there', () => {
    const r = rows(habit({ id: 'a', timeOfDay: 'evening' }), habit({ id: 'b', order: 1, timeOfDay: 'anytime' }))
    const s = sectionRows(r, 9, false)
    expect(s.later).toEqual([])
    expect(s.now).toHaveLength(2)
    expect(s.hero).toBeUndefined()
  })
  it('keeps a just-finished row in place until it is settled', () => {
    const d = data({ habits: [habit({ id: 'a' }), habit({ id: 'b', order: 1 })], logs: [{ habitId: 'a', date: D.fri, done: true }] })
    const r = view(d).rows
    expect(sectionRows(r, 9, true, () => false).done).toHaveLength(0)
    expect(sectionRows(r, 9, true, () => true).done.map((x) => x.habit.id)).toEqual(['a'])
  })
  it('a snooze moves a habit later, and into Later when it leaves the window', () => {
    const h = habit({ id: 'a', reminder: '10:00' })
    expect(sectionRows([view(data({ habits: [h] })).rows[0]], 9, true).now).toHaveLength(1)
    const r = snoozed(h, 13)
    expect(effectiveHour(r)).toBe(13)
    expect(sectionRows([r], 9, true).later).toHaveLength(1)
  })
  it('flags overdue only past one hour, only today, only while open', () => {
    const r = rows(habit({ reminder: '08:00' }))[0]
    expect(isOverdue(r, 9, true)).toBe(false)
    expect(isOverdue(r, 10, true)).toBe(true)
    expect(isOverdue(r, 10, false)).toBe(false)
  })
  it('snoozes three hours past the later of now and the schedule, capped at 23', () => {
    const r = rows(habit({ reminder: '08:00' }))[0]
    expect(snoozeHour(r, 10)).toBe(13)
    expect(snoozeHour(rows(habit({ reminder: '15:00' }))[0], 10)).toBe(18)
    expect(snoozeHour(rows(habit({ timeOfDay: 'anytime' }))[0], 10)).toBe(13)
    expect(snoozeHour(rows(habit({ reminder: '22:00' }))[0], 22)).toBe(23)
  })
  it('keeps a snooze-only log from being treated as empty', () => {
    expect(isEmptyLog({ habitId: 'a', date: D.fri, done: false, snoozedTo: 14 })).toBe(false)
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
