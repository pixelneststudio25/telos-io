import { useSyncExternalStore } from 'react'
import type { Data, DateKey, Habit, HabitNote, Log, Season, Settings, TimerState } from '../domain/types'
import { finalize, isEmptyLog, shieldsLeft, timerSeconds } from '../domain/today'
import { addDays } from '../domain/dates'
import { TelosDB, replaceAll } from './db'

export interface Snapshot { data: Data; timer: TimerState | null }

/**
 * The one live copy of the user's data. Actions update memory first (so the screen reacts at once)
 * and write to IndexedDB behind it. A failed write calls onError and never blocks the screen.
 */
export class Store {
  private snap: Snapshot
  private listeners = new Set<() => void>()
  constructor(private db: TelosDB, data: Data, timer: TimerState | null = null, private onError: (e: unknown) => void = () => {}) {
    this.snap = { data, timer }
  }
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l) } }
  getSnapshot = () => this.snap

  private commit(next: Partial<Snapshot>) { this.snap = { ...this.snap, ...next }; this.listeners.forEach((l) => l()) }
  private save(job: () => Promise<unknown>) { job().catch(this.onError) }
  private logOf = (id: string, key: DateKey) => this.snap.data.logs.find((l) => l.habitId === id && l.date === key)

  private writeLog(h: Habit, key: DateKey, change: (l: Log) => Log): Log {
    const cur = this.logOf(h.id, key) ?? { habitId: h.id, date: key, done: false }
    const next = finalize(h, change(cur), key)
    const logs = this.snap.data.logs.filter((l) => !(l.habitId === h.id && l.date === key))
    if (isEmptyLog(next)) {
      this.commit({ data: { ...this.snap.data, logs } })
      this.save(() => this.db.logs.delete([h.id, key]))
    } else {
      this.commit({ data: { ...this.snap.data, logs: [...logs, next] } })
      this.save(() => this.db.logs.put(next))
    }
    return next
  }

  addHabit(habit: Habit) {
    const habits = [...this.snap.data.habits, habit].sort((a, b) => a.order - b.order)
    this.commit({ data: { ...this.snap.data, habits } })
    this.save(() => this.db.habits.put(habit))
  }

  updateHabit(habit: Habit) {
    const exists = this.snap.data.habits.some((h) => h.id === habit.id)
    if (!exists) return
    const habits = this.snap.data.habits.map((h) => h.id === habit.id ? habit : h).sort((a, b) => a.order - b.order)
    this.commit({ data: { ...this.snap.data, habits } })
    this.save(() => this.db.habits.put(habit))
  }


  /** Create a Season and establish both sides of every habit relationship in one transaction. */
  async createSeason(season: Season, habitIds: string[] = []) {
    const ids = [...new Set(habitIds)]
    const current = this.snap.data
    const habits = current.habits.map((h) => ids.includes(h.id) ? { ...h, seasonId: season.id } : h)
    if (ids.some((id) => !current.habits.some((h) => h.id === id && !h.archivedAt))) throw new Error('Every attached habit must exist and be active.')
    if (ids.some((id) => current.habits.some((h) => h.id === id && h.seasonId && h.seasonId !== season.id))) throw new Error('A habit can belong to only one Season.')
    const nextSeason = { ...season, habitIds: ids }
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.seasons.add(nextSeason)
      await this.db.habits.bulkPut(habits.filter((h) => ids.includes(h.id)))
    })
    this.commit({ data: { ...current, habits, seasons: [...current.seasons, nextSeason] } })
  }

  /** Update Season metadata and safely reconcile automatic temporary-habit archive stamps. */
  async updateSeasonAndReconcile(season: Season, today: DateKey) {
    const current = this.snap.data
    if (!current.seasons.some((s) => s.id === season.id)) return
    const nextHabits = current.habits.map((h) => {
      if (h.seasonId !== season.id || !h.archiveAtSeasonEnd) return h
      const previous = h.seasonAutoArchive
      let next = { ...h }
      if (previous?.seasonId === season.id && next.archivedAt === previous.date) {
        if (today < addDays(season.endsAt, 1)) {
          next.archivedAt = undefined
          next.seasonAutoArchive = undefined
        } else if (previous.date !== addDays(season.endsAt, 1)) {
          next.archivedAt = addDays(season.endsAt, 1)
          next.seasonAutoArchive = { seasonId: season.id, date: addDays(season.endsAt, 1) }
        }
      }
      return next
    })
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.seasons.put(season)
      await this.db.habits.bulkPut(nextHabits.filter((h, i) => h !== current.habits[i]))
    })
    this.commit({ data: { ...current, seasons: current.seasons.map((s) => s.id === season.id ? season : s), habits: nextHabits } })
    await this.reconcileSeasonLifecycle(today)
  }

  async assignHabitToSeason(habitId: string, seasonId: string) {
    const d = this.snap.data
    const h = d.habits.find((x) => x.id === habitId)
    const target = d.seasons.find((x) => x.id === seasonId)
    if (!h || h.archivedAt || !target) throw new Error('Choose an existing active habit and Season.')
    if (h.seasonId && h.seasonId !== seasonId) throw new Error('This habit already belongs to another Season. Unassign it first.')
    const nextHabit = { ...h, seasonId }
    const nextSeasons = d.seasons.map((s) => s.id === seasonId ? { ...s, habitIds: [...new Set([...s.habitIds, habitId])] } : s)
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.habits.put(nextHabit)
      await this.db.seasons.bulkPut(nextSeasons)
    })
    this.commit({ data: { ...d, habits: d.habits.map((x) => x.id === habitId ? nextHabit : x), seasons: nextSeasons } })
  }

  async unassignHabitFromSeason(habitId: string) {
    const d = this.snap.data
    const h = d.habits.find((x) => x.id === habitId)
    if (!h?.seasonId) return
    const nextHabit = { ...h, seasonId: undefined, archiveAtSeasonEnd: false, seasonAutoArchive: undefined }
    const nextSeasons = d.seasons.map((s) => s.id === h.seasonId ? { ...s, habitIds: s.habitIds.filter((id) => id !== habitId) } : s)
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.habits.put(nextHabit)
      await this.db.seasons.bulkPut(nextSeasons)
    })
    this.commit({ data: { ...d, habits: d.habits.map((x) => x.id === habitId ? nextHabit : x), seasons: nextSeasons } })
  }

  async removeUpcomingSeason(seasonId: string, today: DateKey) {
    const d = this.snap.data
    const season = d.seasons.find((s) => s.id === seasonId)
    if (!season) return
    if (season.startsAt <= today) throw new Error('Only an upcoming Season can be removed. Past and active Seasons are kept as history.')
    const nextSeasons = d.seasons.filter((s) => s.id !== seasonId)
    const nextHabits = d.habits.map((h) => h.seasonId === seasonId ? { ...h, seasonId: undefined, archiveAtSeasonEnd: false, seasonAutoArchive: undefined } : h)
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.seasons.delete(seasonId)
      await this.db.habits.bulkPut(nextHabits.filter((h, i) => h !== d.habits[i]))
    })
    this.commit({ data: { ...d, habits: nextHabits, seasons: nextSeasons } })
  }

  async archiveHabit(habitId: string, today: DateKey, nowMs = Date.now()) {
    const d = this.snap.data
    const h = d.habits.find((x) => x.id === habitId)
    if (!h || h.archivedAt) return
    const nextHabit = { ...h, archivedAt: today, seasonAutoArchive: undefined }
    let logs = d.logs
    let timer = this.snap.timer
    if (timer?.habitId === habitId) {
      const seconds = timerSeconds(this.logOf(habitId, timer.date), timer, habitId, timer.date, nowMs)
      const log = finalize(h, { ...(this.logOf(habitId, timer.date) ?? { habitId, date: timer.date, done: false }), seconds, skipped: false }, timer.date)
      logs = [...d.logs.filter((l) => !(l.habitId === habitId && l.date === timer!.date)), ...(isEmptyLog(log) ? [] : [log])]
      timer = null
    }
    await this.db.transaction('rw', [this.db.habits, this.db.logs, this.db.kv], async () => {
      await this.db.habits.put(nextHabit)
      if (logs !== d.logs) {
        const log = logs.find((l) => l.habitId === habitId && l.date === this.snap.timer?.date)
        if (log) await this.db.logs.put(log)
        else if (this.snap.timer) await this.db.logs.delete([habitId, this.snap.timer.date])
      }
      if (!timer) await this.db.kv.delete('timer')
    })
    this.commit({ data: { ...d, habits: d.habits.map((x) => x.id === habitId ? nextHabit : x), logs }, timer })
  }

  async restoreHabit(habitId: string) {
    const d = this.snap.data
    const h = d.habits.find((x) => x.id === habitId)
    if (!h?.archivedAt) return
    const maxOrder = d.habits.filter((x) => !x.archivedAt).reduce((m, x) => Math.max(m, x.order), -1)
    const wasSeasonAutoArchived = !!h.seasonAutoArchive && h.archivedAt === h.seasonAutoArchive.date
    const nextHabit = { ...h, archivedAt: undefined, seasonAutoArchive: undefined, archiveAtSeasonEnd: wasSeasonAutoArchived ? false : h.archiveAtSeasonEnd, order: maxOrder + 1 }
    await this.db.habits.put(nextHabit)
    this.commit({ data: { ...d, habits: [...d.habits.filter((x) => x.id !== habitId), nextHabit].sort((a, b) => a.order - b.order) } })
  }

  async reorderHabits(orderedIds: string[]) {
    const d = this.snap.data
    const active = d.habits.filter((h) => !h.archivedAt)
    if (orderedIds.length !== active.length || new Set(orderedIds).size !== active.length || orderedIds.some((id) => !active.some((h) => h.id === id))) throw new Error('The new habit order is incomplete or invalid.')
    const order = new Map(orderedIds.map((id, i) => [id, i]))
    const archived = d.habits.filter((h) => !!h.archivedAt).sort((a, b) => a.order - b.order)
    const nextHabits = [...active.map((h) => ({ ...h, order: order.get(h.id)! })), ...archived.map((h, i) => ({ ...h, order: orderedIds.length + i }))]
    await this.db.habits.bulkPut(nextHabits)
    this.commit({ data: { ...d, habits: nextHabits.sort((a, b) => a.order - b.order) } })
  }

  async addHabitNote(note: HabitNote) {
    if (!this.snap.data.habits.some((h) => h.id === note.habitId)) throw new Error('The habit for this journal entry no longer exists.')
    const notes = [...this.snap.data.habitNotes, note]
    await this.db.habitNotes.add(note)
    this.commit({ data: { ...this.snap.data, habitNotes: notes } })
  }
  async updateHabitNote(note: HabitNote) {
    if (!this.snap.data.habitNotes.some((n) => n.id === note.id && n.habitId === note.habitId)) return
    await this.db.habitNotes.put(note)
    this.commit({ data: { ...this.snap.data, habitNotes: this.snap.data.habitNotes.map((n) => n.id === note.id ? note : n) } })
  }
  async deleteHabitNote(noteId: string) {
    await this.db.habitNotes.delete(noteId)
    this.commit({ data: { ...this.snap.data, habitNotes: this.snap.data.habitNotes.filter((n) => n.id !== noteId) } })
  }

  /** Idempotent end-of-Season reconciliation. Season dates never move for global Pause mode. */
  async reconcileSeasonLifecycle(today: DateKey, nowMs = Date.now()) {
    const d = this.snap.data
    let changed = false
    const nextHabits = d.habits.map((h) => {
      if (!h.seasonId || !h.archiveAtSeasonEnd) return h
      const season = d.seasons.find((s) => s.id === h.seasonId)
      if (!season) return h
      const archiveDate = addDays(season.endsAt, 1)
      const marker = h.seasonAutoArchive
      let next = h
      if (marker?.seasonId === season.id && h.archivedAt === marker.date && today < archiveDate) {
        next = { ...h, archivedAt: undefined, seasonAutoArchive: undefined }
      } else if (today >= archiveDate && !h.archivedAt) {
        next = { ...h, archivedAt: archiveDate, seasonAutoArchive: { seasonId: season.id, date: archiveDate } }
      } else if (marker?.seasonId === season.id && h.archivedAt === marker.date && marker.date !== archiveDate) {
        next = today < archiveDate
          ? { ...h, archivedAt: undefined, seasonAutoArchive: undefined }
          : { ...h, archivedAt: archiveDate, seasonAutoArchive: { seasonId: season.id, date: archiveDate } }
      }
      if (next !== h) changed = true
      return next
    })
    if (!changed) return false
    const runningTimer = this.snap.timer
    let timer = runningTimer
    let logs = d.logs
    const timerHabit = runningTimer ? d.habits.find((h) => h.id === runningTimer.habitId) : undefined
    if (runningTimer && timerHabit && nextHabits.find((h) => h.id === runningTimer.habitId)?.archivedAt) {
      const end = timerHabit.seasonId ? d.seasons.find((s) => s.id === timerHabit.seasonId)?.endsAt : undefined
      const boundary = end ? new Date(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, Number(end.slice(8, 10)) + 1).getTime() : nowMs
      const cappedNow = Math.min(nowMs, boundary)
      if (runningTimer.date <= (end ?? today) && cappedNow > runningTimer.startedAt) {
        const seconds = timerSeconds(this.logOf(runningTimer.habitId, runningTimer.date), runningTimer, runningTimer.habitId, runningTimer.date, cappedNow)
        const log = finalize(timerHabit, { ...(this.logOf(runningTimer.habitId, runningTimer.date) ?? { habitId: runningTimer.habitId, date: runningTimer.date, done: false }), seconds, skipped: false }, runningTimer.date)
        logs = [...d.logs.filter((l) => !(l.habitId === runningTimer.habitId && l.date === runningTimer.date)), ...(isEmptyLog(log) ? [] : [log])]
      }
      timer = null
    }
    await this.db.transaction('rw', [this.db.habits, this.db.logs, this.db.kv], async () => {
      await this.db.habits.bulkPut(nextHabits.filter((h, i) => h !== d.habits[i]))
      if (logs !== d.logs) {
        const changedLog = runningTimer && logs.find((l) => l.habitId === runningTimer.habitId && l.date === runningTimer.date)
        if (changedLog) await this.db.logs.put(changedLog)
        else if (runningTimer) await this.db.logs.delete([runningTimer.habitId, runningTimer.date])
      }
      if (!timer) await this.db.kv.delete('timer')
    })
    this.commit({ data: { ...d, habits: nextHabits, logs }, timer })
    return true
  }

  updateSeason(season: Season) {
    const exists = this.snap.data.seasons.some((s) => s.id === season.id)
    if (!exists) return
    const seasons = this.snap.data.seasons.map((s) => s.id === season.id ? season : s)
    this.commit({ data: { ...this.snap.data, seasons } })
    this.save(() => this.db.seasons.put(season))
  }

  /** Done or not habits. Marking done clears a skip. Returns the new state. */
  toggleDone(h: Habit, key: DateKey): boolean {
    return this.writeLog(h, key, (l) => ({ ...l, done: !l.done, skipped: false })).done
  }
  setCount(h: Habit, key: DateKey, value: number) {
    this.writeLog(h, key, (l) => ({ ...l, value: Math.max(0, Math.min(999, Math.round(value))), skipped: false }))
  }
  toggleItem(h: Habit, key: DateKey, itemId: string) {
    this.writeLog(h, key, (l) => {
      const set = new Set(l.items ?? [])
      if (set.has(itemId)) set.delete(itemId); else set.add(itemId)
      return { ...l, items: [...set], skipped: false }
    })
  }
  setSkipped(h: Habit, key: DateKey, on: boolean) {
    this.writeLog(h, key, (l) => ({ ...l, skipped: on || undefined }))
  }

  /** Streak shield: two a month. Returns false when none are left. */
  setShield(h: Habit, key: DateKey, on: boolean): boolean {
    const d = this.snap.data
    const has = d.shields.some((s) => s.habitId === h.id && s.date === key)
    if (on === has) return true
    if (on && shieldsLeft(d, key) === 0) return false
    const shields = on ? [...d.shields, { habitId: h.id, date: key }] : d.shields.filter((s) => !(s.habitId === h.id && s.date === key))
    this.commit({ data: { ...d, shields } })
    this.save(() => (on ? this.db.shields.put({ habitId: h.id, date: key }) : this.db.shields.delete([h.id, key])))
    return true
  }

  // Timer: a running timer is only a start timestamp. Pausing or finishing folds the elapsed time into the day's log.
  private setTimer(timer: TimerState | null) {
    this.commit({ timer })
    this.save(() => (timer ? this.db.kv.put({ key: 'timer', value: timer }) : this.db.kv.delete('timer')))
  }
  startTimer(h: Habit, key: DateKey, nowMs: number) {
    const t = this.snap.timer
    if (t && t.habitId === h.id && t.date === key) return
    if (t) this.pauseTimer(nowMs)
    this.setTimer({ habitId: h.id, date: key, startedAt: nowMs })
  }
  pauseTimer(nowMs: number) {
    const t = this.snap.timer
    if (!t) return
    const h = this.snap.data.habits.find((x) => x.id === t.habitId)
    if (h) {
      const total = timerSeconds(this.logOf(h.id, t.date), t, h.id, t.date, nowMs)
      this.writeLog(h, t.date, (l) => ({ ...l, seconds: total, skipped: false }))
    }
    this.setTimer(null)
  }

  finishTimer(h: Habit, key: DateKey, nowMs: number) {
    if (this.snap.timer?.habitId === h.id && this.snap.timer.date === key) this.pauseTimer(nowMs)
    this.writeLog(h, key, (l) => ({ ...l, done: true, skipped: false }))
  }
  addMinutes(h: Habit, key: DateKey, minutes: number) {
    this.writeLog(h, key, (l) => ({ ...l, seconds: Math.max(0, (l.seconds ?? 0) + Math.round(minutes * 60)), skipped: false }))
  }
  resetTimerLog(h: Habit, key: DateKey) {
    if (this.snap.timer?.habitId === h.id && this.snap.timer.date === key) this.setTimer(null)
    this.writeLog(h, key, (l) => ({ ...l, seconds: 0, done: false }))
  }
  /** Called every second while a timer runs. Finishes it silently at the target. Returns the habit when it finished now. */
  tickTimer(nowMs: number): Habit | null {
    const t = this.snap.timer
    if (!t) return null
    const h = this.snap.data.habits.find((x) => x.id === t.habitId)
    if (!h || h.archivedAt) { this.setTimer(null); return null }
    if (h.timerMode === 'stopwatch' || timerSeconds(this.logOf(h.id, t.date), t, h.id, t.date, nowMs) < h.minutes * 60) return null
    this.writeLog(h, t.date, (l) => ({ ...l, seconds: Math.max(l.seconds ?? 0, h.minutes * 60), skipped: false }))
    this.setTimer(null)
    return h
  }

  async replaceData(data: Data) {
    this.commit({ data, timer: null })
    await replaceAll(this.db, data).catch(this.onError)
    this.save(() => this.db.kv.delete('timer'))
  }
  async updateSettings(patch: Partial<Settings>) {
    const settings = { ...this.snap.data.settings, ...patch }
    this.commit({ data: { ...this.snap.data, settings } })
    this.save(() => this.db.kv.put({ key: 'settings', value: settings }))
  }
}

export function useStore(store: Store): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
