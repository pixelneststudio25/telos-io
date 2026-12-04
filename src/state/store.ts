import { useSyncExternalStore } from 'react'
import type { Data, DateKey, Habit, Log, Season, Settings, TimerState } from '../domain/types'
import { finalize, isEmptyLog, shieldsLeft, timerSeconds } from '../domain/today'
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
