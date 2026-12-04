import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { emptyData } from '../src/domain/types'
import { D, habit, item } from './helpers'

let n = 0
async function make(habits = [habit()], onError = () => {}) {
  const db = new TelosDB(`store-${n++}`)
  const data = { ...emptyData(), habits }
  await replaceAll(db, data)
  return { db, store: new Store(db, data, null, onError) }
}
const flush = () => new Promise((r) => setTimeout(r, 20))
const logs = (s: Store) => s.getSnapshot().data.logs

describe('store: habit editing', () => {
  it('adds and updates a habit in memory and IndexedDB', async () => {
    const { db, store } = await make([])
    const created = habit({ id: 'new', name: 'Read', type: 'count', goal: 12 })
    store.addHabit(created)
    expect(store.getSnapshot().data.habits).toEqual([created])
    await flush()
    expect((await loadAll(db)).habits).toEqual([created])
    const changed = { ...created, name: 'Read 20 pages', goal: 20 }
    store.updateHabit(changed)
    expect(store.getSnapshot().data.habits).toEqual([changed])
    await flush()
    expect((await loadAll(db)).habits).toEqual([changed])
  })
})

describe('store: logging', () => {
  it('toggles a done habit, saves it, and removes the log when it is undone', async () => {
    const { db, store } = await make()
    const h = store.getSnapshot().data.habits[0]
    expect(store.toggleDone(h, D.fri)).toBe(true)
    await flush()
    expect((await loadAll(db)).logs).toEqual([{ habitId: 'h1', date: D.fri, done: true, skipped: false }])
    expect(store.toggleDone(h, D.fri)).toBe(false)
    await flush()
    expect(logs(store)).toEqual([])
    expect((await loadAll(db)).logs).toEqual([])
  })
  it('finishes a count habit at its goal and un-finishes it below', async () => {
    const { store } = await make([habit({ type: 'count', goal: 2 })])
    const h = store.getSnapshot().data.habits[0]
    store.setCount(h, D.fri, 1); expect(logs(store)[0].done).toBe(false)
    store.setCount(h, D.fri, 2); expect(logs(store)[0].done).toBe(true)
    store.setCount(h, D.fri, 1); expect(logs(store)[0].done).toBe(false)
    store.setCount(h, D.fri, -4); expect(logs(store)).toEqual([])
  })
  it('completes a checklist when every item for that weekday is ticked', async () => {
    const h = habit({ type: 'checklist', daysMode: 'derived', items: [item('a'), item('b', [1]), item('c', [5])] })
    const { store } = await make([h])
    store.toggleItem(h, D.fri, 'a'); expect(logs(store)[0].done).toBe(false)
    store.toggleItem(h, D.fri, 'c'); expect(logs(store)[0].done).toBe(true)
    store.toggleItem(h, D.fri, 'c'); expect(logs(store)[0].done).toBe(false)
  })
  it('skips and unskips without touching other days', async () => {
    const { store } = await make()
    const h = store.getSnapshot().data.habits[0]
    store.setSkipped(h, D.thu, true)
    expect(logs(store)).toEqual([{ habitId: 'h1', date: D.thu, done: false, skipped: true }])
    store.setSkipped(h, D.thu, false)
    expect(logs(store)).toEqual([])
  })
  it('marking done clears a skip', async () => {
    const { store } = await make()
    const h = store.getSnapshot().data.habits[0]
    store.setSkipped(h, D.fri, true)
    store.toggleDone(h, D.fri)
    expect(logs(store)[0]).toMatchObject({ done: true, skipped: false })
  })
  it('reports a failed save and keeps the screen state', async () => {
    const errors: unknown[] = []
    const { db, store } = await make([habit()], () => errors.push(1))
    db.close()
    store.toggleDone(store.getSnapshot().data.habits[0], D.fri)
    await flush()
    expect(errors.length).toBeGreaterThan(0)
    expect(logs(store)[0].done).toBe(true)
  })
  it('notifies subscribers', async () => {
    const { store } = await make()
    let calls = 0
    const off = store.subscribe(() => calls++)
    store.toggleDone(store.getSnapshot().data.habits[0], D.fri)
    off()
    store.toggleDone(store.getSnapshot().data.habits[0], D.fri)
    expect(calls).toBe(1)
  })
})

describe('store: shields', () => {
  it('allows two a month, then refuses, and frees one on removal', async () => {
    const hs = [habit({ id: 'a' }), habit({ id: 'b' }), habit({ id: 'c' })]
    const { store } = await make(hs)
    expect(store.setShield(hs[0], D.tue, true)).toBe(true)
    expect(store.setShield(hs[1], D.wed, true)).toBe(true)
    expect(store.setShield(hs[2], D.thu, true)).toBe(false)
    expect(store.getSnapshot().data.shields).toHaveLength(2)
    store.setShield(hs[0], D.tue, false)
    expect(store.setShield(hs[2], D.thu, true)).toBe(true)
  })
})

describe('store: timer', () => {
  const timerHabit = habit({ id: 't', type: 'timer', minutes: 2 })
  it('keeps time by timestamp and folds elapsed seconds into the day on pause', async () => {
    const { db, store } = await make([timerHabit])
    store.startTimer(timerHabit, D.fri, 1_000_000)
    await flush()
    expect((await db.kv.get('timer'))?.value).toEqual({ habitId: 't', date: D.fri, startedAt: 1_000_000 })
    store.pauseTimer(1_045_000)
    expect(store.getSnapshot().timer).toBeNull()
    expect(logs(store)[0]).toMatchObject({ seconds: 45, done: false })
    await flush()
    expect(await db.kv.get('timer')).toBeUndefined()
  })
  it('finishes silently at the target, even when the app was closed past it', async () => {
    const { store } = await make([timerHabit])
    store.startTimer(timerHabit, D.fri, 0)
    expect(store.tickTimer(60_000)).toBeNull()
    const done = store.tickTimer(3_600_000)
    expect(done?.id).toBe('t')
    expect(logs(store)[0]).toMatchObject({ seconds: 120, done: true })
    expect(store.getSnapshot().timer).toBeNull()
  })
  it('lets a stopwatch run past its target until the user marks it done', async () => {
    const stopwatch = { ...timerHabit, timerMode: 'stopwatch' as const }
    const { store } = await make([stopwatch])
    store.startTimer(stopwatch, D.fri, 0)
    expect(store.tickTimer(180_000)).toBeNull()
    expect(store.getSnapshot().timer?.habitId).toBe('t')
    expect(logs(store)).toEqual([])
    store.finishTimer(stopwatch, D.fri, 180_000)
    expect(store.getSnapshot().timer).toBeNull()
    expect(logs(store)[0]).toMatchObject({ seconds: 180, done: true })
  })
  it('accumulates across sessions and counts added minutes', async () => {
    const { store } = await make([timerHabit])
    store.startTimer(timerHabit, D.fri, 0); store.pauseTimer(30_000)
    store.startTimer(timerHabit, D.fri, 100_000); store.pauseTimer(130_000)
    expect(logs(store)[0].seconds).toBe(60)
    store.addMinutes(timerHabit, D.fri, 1)
    expect(logs(store)[0]).toMatchObject({ seconds: 120, done: true })
  })
  it('stops one timer when another starts', async () => {
    const other = habit({ id: 'u', type: 'timer', minutes: 5 })
    const { store } = await make([timerHabit, other])
    store.startTimer(timerHabit, D.fri, 0)
    store.startTimer(other, D.fri, 20_000)
    expect(store.getSnapshot().timer?.habitId).toBe('u')
    expect(logs(store).find((l) => l.habitId === 't')?.seconds).toBe(20)
  })
  it('resets a timer log and clears a running timer', async () => {
    const { store } = await make([timerHabit])
    store.addMinutes(timerHabit, D.fri, 2)
    store.startTimer(timerHabit, D.fri, 0)
    store.resetTimerLog(timerHabit, D.fri)
    expect(logs(store)).toEqual([])
    expect(store.getSnapshot().timer).toBeNull()
  })
  it('drops a timer whose habit was archived', async () => {
    const { store } = await make([{ ...timerHabit, archivedAt: D.thu }])
    store.startTimer(timerHabit, D.fri, 0)
    expect(store.tickTimer(1000)).toBeNull()
    expect(store.getSnapshot().timer).toBeNull()
  })
})
