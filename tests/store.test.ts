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

describe('store: Pass 5 data foundations', () => {
  it('keeps Season membership in sync atomically when assigning and unassigning', async () => {
    const { db, store } = await make([habit({ id: 'a' })])
    const season = { id: 's1', name: 'Focus', startsAt: '2026-12-01', endsAt: '2026-12-30', habitIds: [] as string[] }
    await store.createSeason(season, ['a'])
    expect(store.getSnapshot().data.habits[0].seasonId).toBe('s1')
    expect(store.getSnapshot().data.seasons[0].habitIds).toEqual(['a'])
    await store.unassignHabitFromSeason('a')
    await flush()
    const saved = await loadAll(db)
    expect(saved.habits[0].seasonId).toBeUndefined()
    expect(saved.seasons[0].habitIds).toEqual([])
  })

  it('rejects assigning one habit to two Seasons', async () => {
    const { store } = await make([habit({ id: 'a' })])
    await store.createSeason({ id: 's1', name: 'One', startsAt: D.mon, endsAt: D.sun, habitIds: [] })
    await store.createSeason({ id: 's2', name: 'Two', startsAt: D.mon, endsAt: D.sun, habitIds: [] })
    await store.assignHabitToSeason('a', 's1')
    await expect(store.assignHabitToSeason('a', 's2')).rejects.toThrow('only one Season')
  })

  it('archives and restores without deleting logs, day notes or habit journal entries', async () => {
    const { db, store } = await make([habit({ id: 'a' })])
    const data = store.getSnapshot().data
    const log = { habitId: 'a', date: D.mon, done: true }
    const note = { date: D.mon, text: 'Day note' }
    const journal = { id: 'jn1', habitId: 'a', date: D.mon, text: 'Habit note', createdAt: '2026-11-30T08:00:00.000Z', updatedAt: '2026-11-30T08:00:00.000Z' }
    await store.replaceData({ ...data, logs: [log], notes: [note], habitNotes: [journal] })
    await store.archiveHabit('a', D.tue)
    expect(store.getSnapshot().data.habits[0].archivedAt).toBe(D.tue)
    await store.restoreHabit('a')
    await flush()
    const saved = await loadAll(db)
    expect(saved.habits[0].archivedAt).toBeUndefined()
    expect(saved.logs).toEqual([log])
    expect(saved.notes).toEqual([note])
    expect(saved.habitNotes).toEqual([journal])
  })

  it('normalizes active order after archive and restore without changing archived history order', async () => {
    const { store } = await make([habit({ id: 'a', order: 0 }), habit({ id: 'b', order: 1 }), habit({ id: 'c', order: 2 })])
    await store.archiveHabit('b', D.tue)
    const activeAfterArchive = store.getSnapshot().data.habits.filter((item) => !item.archivedAt).sort((a, b) => a.order - b.order)
    expect(activeAfterArchive.map((item) => item.id)).toEqual(['a', 'c'])
    expect(activeAfterArchive.map((item) => item.order)).toEqual([0, 1])
    await store.restoreHabit('b', D.wed)
    const activeAfterRestore = store.getSnapshot().data.habits.filter((item) => !item.archivedAt).sort((a, b) => a.order - b.order)
    expect(activeAfterRestore.map((item) => item.id)).toEqual(['a', 'c', 'b'])
    expect(activeAfterRestore.map((item) => item.order)).toEqual([0, 1, 2])
  })

  it('allows several habits to share one Season when saving from the Add sheet', async () => {
    const { store } = await make([habit({ id: 'first' }), habit({ id: 'second', order: 1 })])
    await store.createSeason({ id: 'shared', name: 'Shared focus', startsAt: D.fri, endsAt: D.sun, habitIds: [] }, ['first'])
    await store.saveHabitWithSeason({ ...habit({ id: 'second', order: 1 }), seasonId: 'shared', archiveAtSeasonEnd: true })
    expect(store.getSnapshot().data.seasons[0].habitIds).toEqual(['first', 'second'])
    expect(store.getSnapshot().data.habits.find((item) => item.id === 'second')?.seasonId).toBe('shared')
  })

  it('restores an expired temporary habit into a chosen new Season atomically', async () => {
    const temporary = habit({ id: 'temp', seasonId: 'old', archiveAtSeasonEnd: true, archivedAt: D.fri, seasonAutoArchive: { seasonId: 'old', date: D.fri } })
    const { store } = await make([habit({ id: 'active-a', order: 0 }), temporary, habit({ id: 'active-b', order: 4 })])
    await store.replaceData({
      ...store.getSnapshot().data,
      seasons: [
        { id: 'old', name: 'Old Season', startsAt: D.mon, endsAt: D.thu, habitIds: ['temp'] },
        { id: 'new', name: 'New Season', startsAt: D.fri, endsAt: '2026-12-10', habitIds: [] },
      ],
    })

    await store.restoreHabitToSeason('temp', 'new', D.fri)
    const data = store.getSnapshot().data
    expect(data.habits.find((item) => item.id === 'temp')).toMatchObject({ archivedAt: undefined, seasonId: 'new', archiveAtSeasonEnd: false, seasonAutoArchive: undefined })
    const activeAfterRestore = data.habits.filter((item) => !item.archivedAt).sort((a, b) => a.order - b.order)
    expect(activeAfterRestore.map((item) => item.id)).toEqual(['active-a', 'active-b', 'temp'])
    expect(activeAfterRestore.map((item) => item.order)).toEqual([0, 1, 2])
    expect(data.seasons.find((season) => season.id === 'old')?.habitIds).toEqual([])
    expect(data.seasons.find((season) => season.id === 'new')?.habitIds).toEqual(['temp'])
  })

  it('reorders active habits and keeps archived habits after the active list', async () => {
    const { store } = await make([habit({ id: 'a', order: 0 }), habit({ id: 'b', order: 1 }), habit({ id: 'c', order: 2, archivedAt: D.mon })])
    await store.reorderHabits(['b', 'a'])
    expect(store.getSnapshot().data.habits.map((h) => h.id)).toEqual(['b', 'a', 'c'])
    expect(store.getSnapshot().data.habits.map((h) => h.order)).toEqual([0, 1, 2])
  })

  it('adds, edits and deletes habit journal entries', async () => {
    const { db, store } = await make([habit({ id: 'a' })])
    const entry = { id: 'n1', habitId: 'a', date: D.fri, text: 'Started', createdAt: '2026-12-04T08:00:00.000Z', updatedAt: '2026-12-04T08:00:00.000Z' }
    await store.addHabitNote(entry)
    await store.updateHabitNote({ ...entry, text: 'Finished', updatedAt: '2026-12-04T09:00:00.000Z' })
    expect((await loadAll(db)).habitNotes[0].text).toBe('Finished')
    await store.deleteHabitNote('n1')
    expect((await loadAll(db)).habitNotes).toEqual([])
  })

  it('archives temporary habits the day after Season end, idempotently and regardless of global Pause', async () => {
    const temporary = habit({ id: 'temp', seasonId: 's1', archiveAtSeasonEnd: true })
    const season = { id: 's1', name: 'Sprint', startsAt: D.mon, endsAt: D.wed, habitIds: ['temp'] }
    const { db, store } = await make([temporary])
    await store.createSeason(season, ['temp'])
    // Global Pause overlaps the Season; it does not change the Season end date.
    await store.updateSettings({ pause: { from: D.mon, to: D.sun } })
    expect(await store.reconcileSeasonLifecycle('2026-12-04')).toBe(true)
    expect(store.getSnapshot().data.habits[0]).toMatchObject({ archivedAt: D.thu, seasonAutoArchive: { seasonId: 's1', date: D.thu } })
    expect(await store.reconcileSeasonLifecycle('2026-12-04')).toBe(false)
    await flush()
    expect((await loadAll(db)).habits[0].archivedAt).toBe(D.thu)
  })

  it('caps a running timer at the inclusive Season boundary and clears the timer', async () => {
    const temporary = habit({ id: 'temp', seasonId: 's1', archiveAtSeasonEnd: true, type: 'timer', minutes: 30 })
    const { db, store } = await make([temporary])
    const season = { id: 's1', name: 'Sprint', startsAt: D.mon, endsAt: D.wed, habitIds: ['temp'] }
    await store.createSeason(season, ['temp'])
    await flush()
    const startedAt = new Date(2026, 11, 2, 9, 0, 0).getTime()
    store.startTimer(store.getSnapshot().data.habits[0], D.wed, startedAt)
    await flush()

    await store.reconcileSeasonLifecycle(D.thu, new Date(2026, 11, 4, 12, 0, 0).getTime())
    expect(store.getSnapshot().timer).toBeNull()
    expect(store.getSnapshot().data.logs[0]).toMatchObject({ habitId: 'temp', date: D.wed, seconds: 15 * 60 * 60 })
    expect(await db.kv.get('timer')).toBeUndefined()
    expect(await db.logs.get(['temp', D.wed])).toMatchObject({ seconds: 15 * 60 * 60 })
  })

  it('persists a Season close-out acknowledgement only once', async () => {
    const { db, store } = await make([])
    const season = { id: 'past', name: 'Finished focus', startsAt: D.mon, endsAt: D.thu, habitIds: [] }
    await store.createSeason(season)
    await store.acknowledgeSeasonCloseout('past', D.fri)
    await store.acknowledgeSeasonCloseout('past', D.sat)
    expect(store.getSnapshot().data.seasons[0].closeoutSeenAt).toBe(D.fri)
    expect((await db.seasons.get('past'))?.closeoutSeenAt).toBe(D.fri)
  })

  it('restores a Season-auto-archived habit as an ongoing habit so it is not immediately archived again', async () => {
    const temporary = habit({ id: 'temp', seasonId: 's1', archiveAtSeasonEnd: true, archivedAt: '2026-12-04', seasonAutoArchive: { seasonId: 's1', date: '2026-12-04' } })
    const { store } = await make([temporary])
    await store.restoreHabit('temp')
    expect(store.getSnapshot().data.habits[0]).toMatchObject({ archivedAt: undefined, archiveAtSeasonEnd: false, seasonId: 's1' })
  })

  it('reverses only its own automatic archive when the Season is extended', async () => {
    const temporary = habit({ id: 'temp', seasonId: 's1', archiveAtSeasonEnd: true })
    const season = { id: 's1', name: 'Sprint', startsAt: D.mon, endsAt: D.wed, habitIds: ['temp'] }
    const { store } = await make([temporary])
    await store.createSeason(season, ['temp'])
    // Let the Season lifecycle archive it naturally, so the marker is exactly what production writes.
    expect(await store.reconcileSeasonLifecycle('2026-12-04')).toBe(true)
    expect(store.getSnapshot().data.habits[0]).toMatchObject({ archivedAt: D.thu, seasonAutoArchive: { seasonId: 's1', date: D.thu } })
    await store.updateSeasonAndReconcile({ ...season, endsAt: '2026-12-10' }, '2026-12-05')
    expect(store.getSnapshot().data.habits[0].archivedAt).toBeUndefined()
    expect(store.getSnapshot().data.habits[0].seasonAutoArchive).toBeUndefined()
  })

  it('saves Season membership and habit links together, retaining archived members as history', async () => {
    const { db, store } = await make([habit({ id: 'a' }), habit({ id: 'b', order: 1 }), habit({ id: 'c', order: 2 })])
    const season = { id: 's1', name: 'Focus', startsAt: D.mon, endsAt: D.sun, habitIds: [] as string[] }
    await store.saveSeasonWithHabits(season, ['a', 'b'], D.fri)
    await store.archiveHabit('b', D.fri)
    await store.saveSeasonWithHabits({ ...season, name: 'Focused week' }, ['c'], D.fri)
    await flush()

    const saved = await loadAll(db)
    expect(saved.seasons[0]).toMatchObject({ name: 'Focused week', habitIds: ['c', 'b'] })
    expect(saved.habits.find((h) => h.id === 'a')?.seasonId).toBeUndefined()
    expect(saved.habits.find((h) => h.id === 'b')).toMatchObject({ seasonId: 's1', archivedAt: D.fri })
    expect(saved.habits.find((h) => h.id === 'c')?.seasonId).toBe('s1')
  })

  it('saves new and edited habits with bidirectional Season membership', async () => {
    const { db, store } = await make([])
    const season = { id: 's1', name: 'Focus', startsAt: D.mon, endsAt: D.sun, habitIds: [] as string[] }
    await store.saveSeasonWithHabits(season, [], D.fri)
    const created = habit({ id: 'new-season-habit', seasonId: 's1', archiveAtSeasonEnd: true })
    await store.saveHabitWithSeason(created)
    expect(store.getSnapshot().data.seasons[0].habitIds).toEqual([created.id])
    await store.saveHabitWithSeason({ ...created, seasonId: undefined, archiveAtSeasonEnd: false })
    await flush()

    const saved = await loadAll(db)
    expect(saved.habits[0].seasonId).toBeUndefined()
    expect(saved.seasons[0].habitIds).toEqual([])
  })

  it('rejects adding a habit already assigned to another Season', async () => {
    const { store } = await make([habit({ id: 'a', seasonId: 's1' })])
    await store.createSeason({ id: 's1', name: 'One', startsAt: D.mon, endsAt: D.sun, habitIds: ['a'] })
    await store.createSeason({ id: 's2', name: 'Two', startsAt: D.mon, endsAt: D.sun, habitIds: [] })
    await expect(store.saveSeasonWithHabits({ id: 's2', name: 'Two', startsAt: D.mon, endsAt: D.sun, habitIds: [] }, ['a'], D.fri)).rejects.toThrow('only one Season')
  })
})

describe('store: gestures, snooze and exact Undo', () => {
  it('completes a habit of any kind in one move', async () => {
    const water = habit({ id: 'w', type: 'count', goal: 8 })
    const list = habit({ id: 'l', type: 'checklist', daysMode: 'derived', items: [item('a'), item('b')], order: 1 })
    const plain = habit({ id: 'p', order: 2 })
    const timer = habit({ id: 't', type: 'timer', minutes: 10, order: 3 })
    const { store } = await make([water, list, plain, timer])
    for (const h of [water, list, plain, timer]) store.completeHabit(h, D.fri, Date.now())
    const byId = (id: string) => logs(store).find((l) => l.habitId === id)
    expect(byId('w')).toMatchObject({ done: true, value: 8 })
    expect(byId('l')).toMatchObject({ done: true, items: ['a', 'b'] })
    expect(byId('p')?.done).toBe(true)
    expect(byId('t')?.done).toBe(true)
  })

  it('restores the exact earlier log, or removes it when there was none', async () => {
    const water = habit({ id: 'w', type: 'count', goal: 8 })
    const { store, db } = await make([water])
    store.setCount(water, D.fri, 3)
    const before = store.snapshotLog(water, D.fri)
    store.completeHabit(water, D.fri, Date.now())
    expect(logs(store)[0].value).toBe(8)
    store.restoreLog(water, D.fri, before)
    expect(logs(store)[0]).toMatchObject({ value: 3, done: false })
    store.restoreLog(water, D.fri, undefined)
    expect(logs(store)).toEqual([])
    await flush()
    expect((await loadAll(db)).logs).toEqual([])
  })

  it('snoozes a habit, persists it, and Undo takes the snooze back', async () => {
    const h = habit({ id: 'r', reminder: '10:00' })
    const { store, db } = await make([h])
    const before = store.snapshotLog(h, D.fri)
    store.setSnooze(h, D.fri, 13)
    expect(logs(store)[0].snoozedTo).toBe(13)
    await flush()
    expect((await loadAll(db)).logs[0].snoozedTo).toBe(13)
    store.restoreLog(h, D.fri, before)
    expect(logs(store)).toEqual([])
  })
})
