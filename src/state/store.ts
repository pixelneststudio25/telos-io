import { liveTasks } from '../domain/plan'
import { complete, type ScheduledTask } from '../domain/taskSchedule'
import { ACCOUNT_KEY, AUTH_KEY, SYNC_KEY } from '../lib/account'
import { useSyncExternalStore } from 'react'
import type { Challenge, ChallengeEndReason, Data, DateKey, Habit, HabitNote, Log, Reflection, Season, Settings, TimerState } from '../domain/types'
import { CHALLENGE_LENGTHS, evaluateChallenge, habitProblem, isChallengeOpen } from '../domain/challenge'
import { finalize, isEmptyLog, shieldsLeft, timerSeconds } from '../domain/today'
import { addDays, toKey } from '../domain/dates'
import { habitPausedOn, itemsForDay } from '../domain/schedule'
import { pauseFrom, resumeOn } from '../domain/habitsView'
import { emptyData, REFLECTION_MAX } from '../domain/types'
import { freshStart } from '../domain/freshStart'
import { TelosDB, replaceAll } from './db'
import { LEGACY_HINT_KEY, NAME_PROMPT_KEY } from '../lib/firstRun'
import { TOUR_KEY } from '../lib/tour'
import { CAROUSEL_KEY } from '../lib/carouselMemory'
import { INSTALL_DISMISS_KEY } from '../lib/install'
import { NOTIFY_ASKED_KEY } from '../lib/notifyAsk'

/** Small per-device conveniences kept in localStorage. Erasing everything clears them too, including the old pre-redesign state. */
export const DEVICE_KEYS = ['telos.v1', 'telos.insight.last', 'telos.greetedOn', LEGACY_HINT_KEY, TOUR_KEY, CAROUSEL_KEY, NAME_PROMPT_KEY, INSTALL_DISMISS_KEY, NOTIFY_ASKED_KEY, ACCOUNT_KEY, AUTH_KEY, SYNC_KEY]

const newChallengeId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export interface Snapshot { data: Data; timer: TimerState | null }

/** Why a habit was left out of a bulk action. Nothing is ever changed silently: the screen counts these. */
export type BulkSkip = 'missing' | 'archived' | 'already' | 'other-season'
export interface BulkResult {
  /** Ids that were changed. */
  changed: string[]
  /** Ids that were left alone, and why. */
  skipped: { id: string; reason: BulkSkip }[]
  /** Puts back exactly what this action changed, in one step. Anything edited since is left as it is. */
  undo: () => Promise<void>
}
const unchanged = (skipped: BulkResult['skipped']): BulkResult => ({ changed: [], skipped, undo: async () => {} })
/** Data without reward markers gets them (see domain/rewards). The rules load on demand; if they cannot, the data is used as it is and nothing is ever pending. */
async function seededRewards(data: Data): Promise<Data> {
  if (data.settings.rewards) return data
  try { return (await import('../domain/rewards')).withSeededRewards(data, toKey(new Date())) } catch { return data }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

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

  /** Persist a habit and both sides of its Season membership in one IndexedDB transaction. */
  async saveHabitWithSeason(habit: Habit) {
    const d = this.snap.data
    const previous = d.habits.find((h) => h.id === habit.id)
    const targetSeason = habit.seasonId ? d.seasons.find((s) => s.id === habit.seasonId) : undefined
    if (habit.seasonId && !targetSeason) throw new Error('That Season no longer exists. Choose another Season.')
    if (previous?.seasonId && habit.seasonId && previous.seasonId !== habit.seasonId) throw new Error('Unassign this habit from its current Season before moving it to another.')
    const nextSeasons = d.seasons.map((season) => {
      const without = season.habitIds.filter((id) => id !== habit.id)
      return season.id === habit.seasonId ? { ...season, habitIds: [...without, habit.id] } : previous?.seasonId === season.id ? { ...season, habitIds: without } : season
    })
    const movedSeason = !!previous?.seasonId && previous.seasonId !== habit.seasonId
    const safeHabit = { ...habit, ...(movedSeason ? { archiveAtSeasonEnd: false, seasonAutoArchive: undefined } : {}), ...(habit.seasonId ? {} : { archiveAtSeasonEnd: false, seasonAutoArchive: undefined }) }
    const nextHabits = previous ? d.habits.map((h) => h.id === habit.id ? safeHabit : h) : [...d.habits, safeHabit]
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.habits.put(safeHabit)
      await this.db.seasons.bulkPut(nextSeasons)
    })
    this.commit({ data: { ...d, habits: nextHabits.sort((a, b) => a.order - b.order), seasons: nextSeasons } })
  }


  /** Create a Season and establish both sides of every habit relationship in one transaction. */
  async createSeason(season: Season, habitIds: string[] = season.habitIds) {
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
    if (h.seasonId && h.seasonId !== seasonId) throw new Error('A habit can belong to only one Season. Unassign it first.')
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


  /** Replace a habit's pauses (undefined clears them). Used by Pause, Resume and their Undo. */
  setHabitPauses(habitId: string, pauses: Habit['pauses']) {
    const h = this.snap.data.habits.find((x) => x.id === habitId)
    if (!h) return
    const next: Habit = { ...h, pauses: pauses && pauses.length ? pauses : undefined }
    this.updateHabit(next)
  }

  /** End a Season now. It keeps its history; `endedAt` lets screens treat it as finished today. */
  async endSeason(seasonId: string, today: DateKey): Promise<Season | undefined> {
    const season = this.snap.data.seasons.find((s) => s.id === seasonId)
    if (!season) return undefined
    await this.updateSeasonAndReconcile({ ...season, endsAt: today < season.endsAt ? today : season.endsAt, endedAt: today }, today)
    return season
  }

  /** Remove a Season completely and detach its habits. Only for Undo of a Season that was just started. */
  async discardSeason(seasonId: string) {
    const d = this.snap.data
    const nextHabits = d.habits.map((h) => h.seasonId === seasonId ? { ...h, seasonId: undefined, archiveAtSeasonEnd: false, seasonAutoArchive: undefined } : h)
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.seasons.delete(seasonId)
      await this.db.habits.bulkPut(nextHabits.filter((h, i) => h !== d.habits[i]))
    })
    this.commit({ data: { ...d, habits: nextHabits, seasons: d.seasons.filter((s) => s.id !== seasonId) } })
  }

  async archiveHabit(habitId: string, today: DateKey, nowMs = Date.now()) {
    const d = this.snap.data
    const h = d.habits.find((x) => x.id === habitId)
    if (!h || h.archivedAt) return
    const nextHabit = { ...h, archivedAt: today, seasonAutoArchive: undefined }
    const activeAfterArchive = d.habits.filter((item) => !item.archivedAt && item.id !== habitId).sort((a, b) => a.order - b.order)
      .map((item, order) => ({ ...item, order }))
    let logs = d.logs
    let timer = this.snap.timer
    if (timer?.habitId === habitId) {
      const seconds = timerSeconds(this.logOf(habitId, timer.date), timer, habitId, timer.date, nowMs)
      const log = finalize(h, { ...(this.logOf(habitId, timer.date) ?? { habitId, date: timer.date, done: false }), seconds, skipped: false }, timer.date)
      logs = [...d.logs.filter((l) => !(l.habitId === habitId && l.date === timer!.date)), ...(isEmptyLog(log) ? [] : [log])]
      timer = null
    }
    await this.db.transaction('rw', [this.db.habits, this.db.logs, this.db.kv], async () => {
      await this.db.habits.bulkPut([...activeAfterArchive, nextHabit])
      if (logs !== d.logs) {
        const log = logs.find((l) => l.habitId === habitId && l.date === this.snap.timer?.date)
        if (log) await this.db.logs.put(log)
        else if (this.snap.timer) await this.db.logs.delete([habitId, this.snap.timer.date])
      }
      if (!timer) await this.db.kv.delete('timer')
    })
    const archived = d.habits.filter((item) => !!item.archivedAt && item.id !== habitId)
    this.commit({ data: { ...d, habits: [...activeAfterArchive, nextHabit, ...archived], logs }, timer })
    // An archived habit drops out of any running challenge; the challenge ends quietly if it was the last one.
    await this.reconcileChallenges(today)
  }

  // ---- Bulk actions (Pass 10c). Each one runs in a single transaction with a single commit, and hands back an `undo`.

  /** Split the asked-for ids into habits to act on and habits to leave alone, each with a reason. */
  private pickHabits(ids: string[], skipIf: (h: Habit) => BulkSkip | null) {
    const targets: Habit[] = []
    const skipped: BulkResult['skipped'] = []
    for (const id of new Set(ids)) {
      const h = this.snap.data.habits.find((x) => x.id === id)
      const why = !h ? 'missing' as const : skipIf(h)
      if (why) skipped.push({ id, reason: why })
      else targets.push(h!)
    }
    return { targets, skipped }
  }

  /**
   * Archive several habits at once, with the same effects as archiveHabit: the order of the rest closes up,
   * a running timer on one of them is finalized, and challenges are reconciled once.
   */
  async archiveHabits(ids: string[], today: DateKey, nowMs = Date.now()): Promise<BulkResult> {
    const d = this.snap.data
    const { targets, skipped } = this.pickHabits(ids, (h) => h.archivedAt ? 'already' : null)
    if (!targets.length) return unchanged(skipped)
    const targetIds = new Set(targets.map((h) => h.id))
    const before = new Map(d.habits.map((h) => [h.id, h]))
    const activeAfter = d.habits.filter((h) => !h.archivedAt && !targetIds.has(h.id)).sort((a, b) => a.order - b.order).map((h, order) => ({ ...h, order }))
    const nowArchived = targets.map((h) => ({ ...h, archivedAt: today, seasonAutoArchive: undefined }))
    const alreadyArchived = d.habits.filter((h) => !!h.archivedAt)

    const timerBefore = this.snap.timer
    const timerHabit = timerBefore && targetIds.has(timerBefore.habitId) ? targets.find((h) => h.id === timerBefore.habitId)! : null
    const timerLogBefore = timerHabit && timerBefore ? this.logOf(timerHabit.id, timerBefore.date) : undefined
    let timerLogAfter: Log | undefined
    let logs = d.logs
    if (timerHabit && timerBefore) {
      const seconds = timerSeconds(timerLogBefore, timerBefore, timerHabit.id, timerBefore.date, nowMs)
      const log = finalize(timerHabit, { ...(timerLogBefore ?? { habitId: timerHabit.id, date: timerBefore.date, done: false }), seconds, skipped: false }, timerBefore.date)
      timerLogAfter = isEmptyLog(log) ? undefined : log
      logs = [...d.logs.filter((l) => !(l.habitId === timerHabit.id && l.date === timerBefore.date)), ...(timerLogAfter ? [timerLogAfter] : [])]
    }

    await this.db.transaction('rw', [this.db.habits, this.db.logs, this.db.kv], async () => {
      await this.db.habits.bulkPut([...activeAfter, ...nowArchived])
      if (timerHabit && timerBefore) {
        if (timerLogAfter) await this.db.logs.put(timerLogAfter)
        else await this.db.logs.delete([timerHabit.id, timerBefore.date])
        await this.db.kv.delete('timer')
      }
    })
    this.commit({ data: { ...d, habits: [...activeAfter, ...nowArchived, ...alreadyArchived], logs }, timer: timerHabit ? null : this.snap.timer })

    // Archived habits drop out of running challenges; a challenge ends quietly if it lost its last habit.
    const challengesBefore = new Map(d.challenges.map((c) => [c.id, c]))
    await this.reconcileChallenges(today)
    const challengesChanged = this.snap.data.challenges.filter((c) => challengesBefore.get(c.id) !== c)

    const undo = async () => {
      const cur = this.snap.data
      const closedUpOrder = new Map(activeAfter.map((h) => [h.id, h.order]))
      const reopened = cur.habits.map((h) => {
        const prev = before.get(h.id)
        if (!prev) return h
        if (targetIds.has(h.id)) return h.archivedAt === today ? { ...h, archivedAt: prev.archivedAt, seasonAutoArchive: prev.seasonAutoArchive } : h
        return closedUpOrder.get(h.id) === h.order ? { ...h, order: prev.order } : h
      })
      // Keep the order contiguous even if something was added meanwhile.
      const activeIds = reopened.filter((h) => !h.archivedAt).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).map((h) => h.id)
      const orderOf = new Map(activeIds.map((id, i) => [id, i]))
      const habits = reopened.map((h) => h.archivedAt ? h : { ...h, order: orderOf.get(h.id) ?? h.order })
      const curById = new Map(cur.habits.map((h) => [h.id, h]))
      const writes = habits.filter((h) => !same(h, curById.get(h.id)))

      let nextLogs = cur.logs
      if (timerHabit && timerBefore) nextLogs = [...cur.logs.filter((l) => !(l.habitId === timerHabit.id && l.date === timerBefore.date)), ...(timerLogBefore ? [timerLogBefore] : [])]
      const timer = timerHabit && !this.snap.timer ? timerBefore : this.snap.timer
      const restoredChallenges = challengesChanged.flatMap((c) => cur.challenges.includes(c) && challengesBefore.has(c.id) ? [challengesBefore.get(c.id)!] : [])
      const challenges = cur.challenges.map((c) => restoredChallenges.find((r) => r.id === c.id) ?? c)

      await this.db.transaction('rw', [this.db.habits, this.db.logs, this.db.kv, this.db.challenges], async () => {
        if (writes.length) await this.db.habits.bulkPut(writes)
        if (timerHabit && timerBefore) {
          if (timerLogBefore) await this.db.logs.put(timerLogBefore)
          else await this.db.logs.delete([timerHabit.id, timerBefore.date])
          if (timer) await this.db.kv.put({ key: 'timer', value: timer })
        }
        if (restoredChallenges.length) await this.db.challenges.bulkPut(restoredChallenges)
      })
      this.commit({ data: { ...cur, habits, logs: nextLogs, challenges }, timer })
    }
    return { changed: targets.map((h) => h.id), skipped, undo }
  }

  /** Replace the pauses of several habits at once. The base for pauseHabits and resumeHabits. */
  async setHabitsPauses(changes: { id: string; pauses: Habit['pauses'] }[]): Promise<BulkResult> {
    const d = this.snap.data
    const wanted = new Map(changes.map((c) => [c.id, c.pauses && c.pauses.length ? c.pauses : undefined]))
    const { targets, skipped } = this.pickHabits([...wanted.keys()], (h) => h.archivedAt ? 'archived' : null)
    if (!targets.length) return unchanged(skipped)
    const targetIds = new Set(targets.map((h) => h.id))
    const prior = new Map(targets.map((h) => [h.id, h.pauses]))
    const next = targets.map((h) => ({ ...h, pauses: wanted.get(h.id) }))
    await this.db.habits.bulkPut(next)
    const nextById = new Map(next.map((h) => [h.id, h]))
    this.commit({ data: { ...d, habits: d.habits.map((h) => nextById.get(h.id) ?? h) } })
    const undo = async () => {
      const cur = this.snap.data
      // Only habits whose pauses are still what this action set go back; later edits stay.
      const back = cur.habits.filter((h) => targetIds.has(h.id) && same(h.pauses, nextById.get(h.id)?.pauses)).map((h) => ({ ...h, pauses: prior.get(h.id) }))
      if (!back.length) return
      await this.db.habits.bulkPut(back)
      const backById = new Map(back.map((h) => [h.id, h]))
      this.commit({ data: { ...cur, habits: cur.habits.map((h) => backById.get(h.id) ?? h) } })
    }
    return { changed: targets.map((h) => h.id), skipped, undo }
  }

  /** Pause several habits from today. Habits that are archived or already paused are left alone. */
  async pauseHabits(ids: string[], today: DateKey): Promise<BulkResult> {
    const { targets, skipped } = this.pickHabits(ids, (h) => h.archivedAt ? 'archived' : habitPausedOn(h, today) ? 'already' : null)
    const done = await this.setHabitsPauses(targets.map((h) => ({ id: h.id, pauses: pauseFrom(h, today) })))
    return { ...done, skipped: [...skipped, ...done.skipped] }
  }

  /** Resume several habits today. Habits that are archived or not paused are left alone. */
  async resumeHabits(ids: string[], today: DateKey): Promise<BulkResult> {
    const { targets, skipped } = this.pickHabits(ids, (h) => h.archivedAt ? 'archived' : !habitPausedOn(h, today) ? 'already' : null)
    const done = await this.setHabitsPauses(targets.map((h) => ({ id: h.id, pauses: resumeOn(h, today) })))
    return { ...done, skipped: [...skipped, ...done.skipped] }
  }

  /**
   * Put several habits into one Season. A habit already in a different Season is skipped (it must be unassigned first),
   * as is one already in this Season or archived.
   */
  async assignHabitsToSeason(ids: string[], seasonId: string): Promise<BulkResult> {
    const d = this.snap.data
    const season = d.seasons.find((s) => s.id === seasonId)
    if (!season) throw new Error('Choose an existing Season.')
    const { targets, skipped } = this.pickHabits(ids, (h) => h.archivedAt ? 'archived' : h.seasonId === seasonId ? 'already' : h.seasonId ? 'other-season' : null)
    if (!targets.length) return unchanged(skipped)
    const targetIds = new Set(targets.map((h) => h.id))
    const nextHabits = targets.map((h) => ({ ...h, seasonId }))
    const nextSeason = { ...season, habitIds: [...new Set([...season.habitIds, ...targetIds])] }
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.habits.bulkPut(nextHabits)
      await this.db.seasons.put(nextSeason)
    })
    const byId = new Map(nextHabits.map((h) => [h.id, h]))
    this.commit({ data: { ...d, habits: d.habits.map((h) => byId.get(h.id) ?? h), seasons: d.seasons.map((s) => s.id === seasonId ? nextSeason : s) } })
    const undo = async () => {
      const cur = this.snap.data
      const back = cur.habits.filter((h) => targetIds.has(h.id) && h.seasonId === seasonId).map((h) => ({ ...h, seasonId: undefined }))
      if (!back.length) return
      const backIds = new Set(back.map((h) => h.id))
      const curSeason = cur.seasons.find((s) => s.id === seasonId)
      const seasonBack = curSeason ? { ...curSeason, habitIds: curSeason.habitIds.filter((id) => !backIds.has(id)) } : undefined
      await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
        await this.db.habits.bulkPut(back)
        if (seasonBack) await this.db.seasons.put(seasonBack)
      })
      const backById = new Map(back.map((h) => [h.id, h]))
      this.commit({ data: { ...cur, habits: cur.habits.map((h) => backById.get(h.id) ?? h), seasons: cur.seasons.map((s) => seasonBack && s.id === seasonId ? seasonBack : s) } })
    }
    return { changed: targets.map((h) => h.id), skipped, undo }
  }

  /**
   * Permanently deletes archived habits, with everything that belongs to them: logs, shields and habit notes go,
   * and the habit leaves its Season's list. Finished challenges keep their result. One transaction, one commit, no Undo.
   * A tombstone is recorded so sync can carry the delete to other devices. Habits that are not archived are never touched.
   */
  async deleteArchivedHabits(ids: string[], now = new Date()): Promise<{ deleted: string[]; skipped: { id: string; reason: 'missing' | 'not-archived' }[] }> {
    const d = this.snap.data
    const skipped: { id: string; reason: 'missing' | 'not-archived' }[] = []
    const gone = new Set<string>()
    for (const id of new Set(ids)) {
      const h = d.habits.find((x) => x.id === id)
      if (!h) skipped.push({ id, reason: 'missing' })
      else if (!h.archivedAt) skipped.push({ id, reason: 'not-archived' })
      else gone.add(id)
    }
    if (!gone.size) return { deleted: [], skipped }
    const list = [...gone]
    const deletedAt = now.toISOString()
    const seasons = d.seasons.map((s) => s.habitIds.some((id) => gone.has(id)) ? { ...s, habitIds: s.habitIds.filter((id) => !gone.has(id)) } : s)
    const changedSeasons = seasons.filter((s, i) => s !== d.seasons[i])
    await this.db.transaction('rw', [this.db.habits, this.db.logs, this.db.shields, this.db.habitNotes, this.db.seasons, this.db.tombstones], async () => {
      await this.db.habits.bulkDelete(list)
      await this.db.logs.where('habitId').anyOf(list).delete()
      await this.db.habitNotes.where('habitId').anyOf(list).delete()
      await this.db.shields.filter((sh) => gone.has(sh.habitId)).delete()
      if (changedSeasons.length) await this.db.seasons.bulkPut(changedSeasons)
      await this.db.tombstones.bulkPut(list.map((id) => ({ id, kind: 'habit' as const, deletedAt })))
    })
    const timerGone = this.snap.timer && gone.has(this.snap.timer.habitId)
    if (timerGone) await this.db.kv.delete('timer')
    this.commit({
      data: { ...d, habits: d.habits.filter((h) => !gone.has(h.id)), logs: d.logs.filter((l) => !gone.has(l.habitId)), shields: d.shields.filter((x) => !gone.has(x.habitId)), habitNotes: d.habitNotes.filter((n) => !gone.has(n.habitId)), seasons },
      ...(timerGone ? { timer: null } : {}),
    })
    return { deleted: list, skipped }
  }

  async restoreHabit(habitId: string, today: DateKey = toKey(new Date())) {
    const d = this.snap.data
    const h = d.habits.find((x) => x.id === habitId)
    if (!h?.archivedAt) return
    const activeBeforeRestore = d.habits.filter((item) => !item.archivedAt).sort((a, b) => a.order - b.order)
      .map((item, order) => ({ ...item, order }))
    const wasSeasonAutoArchived = !!h.seasonAutoArchive && h.archivedAt === h.seasonAutoArchive.date
    const linkedSeason = h.seasonId ? d.seasons.find((season) => season.id === h.seasonId) : undefined
    const linkedSeasonHasEnded = !!h.archiveAtSeasonEnd && !!linkedSeason && linkedSeason.endsAt < today
    const restoreAsOngoing = wasSeasonAutoArchived || linkedSeasonHasEnded
    const nextHabit = { ...h, archivedAt: undefined, seasonAutoArchive: undefined, archiveAtSeasonEnd: restoreAsOngoing ? false : h.archiveAtSeasonEnd, order: activeBeforeRestore.length }
    const archived = d.habits.filter((item) => !!item.archivedAt && item.id !== habitId)
    await this.db.habits.bulkPut([...activeBeforeRestore, nextHabit])
    this.commit({ data: { ...d, habits: [...activeBeforeRestore, nextHabit, ...archived] } })
  }

  /** Restore an expired temporary habit into a new active/upcoming Season by explicit user choice. */
  async restoreHabitToSeason(habitId: string, seasonId: string, today: DateKey = toKey(new Date())) {
    const d = this.snap.data
    const habit = d.habits.find((item) => item.id === habitId)
    const targetSeason = d.seasons.find((item) => item.id === seasonId)
    if (!habit?.archivedAt) throw new Error('This habit is not archived.')
    const previousSeason = habit.seasonId ? d.seasons.find((item) => item.id === habit.seasonId) : undefined
    if (!habit.archiveAtSeasonEnd || !previousSeason || previousSeason.endsAt >= today) throw new Error('Only a temporary habit from an ended Season can be moved during restore.')
    if (!targetSeason || targetSeason.endsAt < today) throw new Error('Choose an active or upcoming Season.')
    if (habit.seasonId === seasonId) throw new Error('Choose a different Season from the one that has ended.')
    const activeBeforeRestore = d.habits.filter((item) => !item.archivedAt).sort((a, b) => a.order - b.order)
      .map((item, order) => ({ ...item, order }))
    const nextHabit = { ...habit, archivedAt: undefined, seasonId, archiveAtSeasonEnd: false, seasonAutoArchive: undefined, order: activeBeforeRestore.length }
    const archived = d.habits.filter((item) => !!item.archivedAt && item.id !== habitId)
    const nextSeasons = d.seasons.map((season) => ({
      ...season,
      habitIds: season.id === seasonId
        ? [...new Set([...season.habitIds.filter((id) => id !== habitId), habitId])]
        : season.habitIds.filter((id) => id !== habitId),
    }))
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.habits.bulkPut([...activeBeforeRestore, nextHabit])
      await this.db.seasons.bulkPut(nextSeasons)
    })
    this.commit({ data: { ...d, habits: [...activeBeforeRestore, nextHabit, ...archived], seasons: nextSeasons } })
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
  /** Words are trimmed and capped, chips de-duplicated, so what is saved is always valid for a backup. */
  private cleanReflection(r: Reflection): Reflection {
    return { ...r, text: r.text.trim().slice(0, REFLECTION_MAX), chips: [...new Set(r.chips)].slice(0, 12) }
  }
  async addReflection(r: Reflection) {
    const next = this.cleanReflection(r)
    if (!next.deletedAt && !next.text) throw new Error('A reflection needs some words.')
    await this.db.reflections.add(next)
    this.commit({ data: { ...this.snap.data, reflections: [...this.snap.data.reflections, next] } })
  }
  /** Edits an answer, or brings one back (Undo). A no-op for an id that does not exist. */
  async updateReflection(r: Reflection) {
    if (!this.snap.data.reflections.some((x) => x.id === r.id)) return
    const next = this.cleanReflection(r)
    if (!next.deletedAt && !next.text) throw new Error('A reflection needs some words.')
    await this.db.reflections.put(next)
    this.commit({ data: { ...this.snap.data, reflections: this.snap.data.reflections.map((x) => x.id === next.id ? next : x) } })
  }
  /** Soft delete for sync: the row stays with `deletedAt`, but the words and chips are cleared so a backup never holds them. */
  async deleteReflection(id: string, now = new Date().toISOString()) {
    const cur = this.snap.data.reflections.find((x) => x.id === id)
    if (!cur || cur.deletedAt) return
    const next: Reflection = { ...cur, text: '', chips: [], deletedAt: now, updatedAt: now }
    await this.db.reflections.put(next)
    this.commit({ data: { ...this.snap.data, reflections: this.snap.data.reflections.map((x) => x.id === id ? next : x) } })
  }
  async deleteHabitNote(noteId: string) {
    await this.db.habitNotes.delete(noteId)
    this.commit({ data: { ...this.snap.data, habitNotes: this.snap.data.habitNotes.filter((n) => n.id !== noteId) } })
  }

  // ---- Challenges ----------------------------------------------------------------------------------------

  /** Create a challenge. Enforces: one open challenge, active daily habits only, no habit in two challenges. */
  async createChallenge(challenge: Challenge, today: DateKey): Promise<Challenge> {
    await this.reconcileChallenges(today)
    const d = this.snap.data
    const name = challenge.name.trim()
    const ids = [...new Set(challenge.habitIds)]
    if (!name) throw new Error('Give the challenge a name.')
    if (!(CHALLENGE_LENGTHS as readonly number[]).includes(challenge.length)) throw new Error('A challenge runs 7, 30 or 66 days.')
    if (challenge.startsAt < today || challenge.startsAt > addDays(today, 1)) throw new Error('A challenge can start today or tomorrow.')
    if (d.challenges.some((c) => c.id === challenge.id)) throw new Error('That challenge already exists.')
    if (!ids.length) throw new Error('Choose at least one habit.')
    for (const id of ids) {
      const problem = habitProblem(d.habits.find((h) => h.id === id))
      if (problem === 'weekly-target') throw new Error('Habits with a weekly target can’t join a challenge.')
      if (problem) throw new Error('Choose habits that exist and are active.')
    }
    if (d.challenges.some(isChallengeOpen)) throw new Error('Finish or stop your current challenge before starting another.')
    const intention = challenge.intention?.trim()
    const next: Challenge = { id: challenge.id, name, length: challenge.length, habitIds: ids, startsAt: challenge.startsAt, ...(intention ? { intention } : {}) }
    await this.db.challenges.add(next)
    this.commit({ data: { ...this.snap.data, challenges: [...this.snap.data.challenges, next] } })
    return next
  }

  /** Stop an open challenge. The attempt stays in history. */
  async endChallenge(id: string, reason: ChallengeEndReason, today: DateKey) {
    const d = this.snap.data
    const c = d.challenges.find((x) => x.id === id)
    if (!c || !isChallengeOpen(c)) return
    const next: Challenge = { ...c, endedAt: today < c.startsAt ? c.startsAt : today, endReason: reason }
    await this.db.challenges.put(next)
    this.commit({ data: { ...d, challenges: d.challenges.map((x) => x.id === id ? next : x) } })
  }

  /** Start again with the same set. The finished attempt is kept; habits that left are dropped from the new set. */
  async restartChallenge(id: string, today: DateKey, newId: string = newChallengeId()): Promise<Challenge> {
    await this.reconcileChallenges(today)
    const d = this.snap.data
    const old = d.challenges.find((x) => x.id === id)
    if (!old) throw new Error('That challenge no longer exists.')
    if (isChallengeOpen(old)) throw new Error('This challenge is still running.')
    const habitIds = old.habitIds.filter((hid) => !habitProblem(d.habits.find((h) => h.id === hid)))
    if (!habitIds.length) throw new Error('None of these habits are available any more. Choose new ones.')
    return this.createChallenge({ id: newId, name: old.name, length: old.length, habitIds, startsAt: today, ...(old.intention ? { intention: old.intention } : {}) }, today)
  }

  /**
   * Idempotent. For each open challenge: records the first missed day as the end, records completion on the
   * final day, drops archived habits from the set, and ends quietly when none remain. Returns true when it changed anything.
   * Finished attempts are never touched, so a backfilled day cannot reopen one.
   */
  async reconcileChallenges(today: DateKey): Promise<boolean> {
    const d = this.snap.data
    if (!d.challenges.some(isChallengeOpen)) return false
    const habits = new Map(d.habits.map((h) => [h.id, h]))
    const changed: Challenge[] = []
    const next = d.challenges.map((c) => {
      if (!isChallengeOpen(c)) return c
      const s = evaluateChallenge(c, d, today)
      let out = c
      if (s.status === 'ended') out = { ...c, endedAt: s.date, endReason: s.reason }
      else if (s.status === 'completed') out = { ...c, completedAt: s.date }
      else {
        const kept = c.habitIds.filter((id) => !habits.get(id)?.archivedAt)
        if (kept.length > 0 && kept.length !== c.habitIds.length) out = { ...c, habitIds: kept }
      }
      if (out !== c) changed.push(out)
      return out
    })
    if (!changed.length) return false
    await this.db.transaction('rw', [this.db.challenges], async () => { await this.db.challenges.bulkPut(changed) })
    this.commit({ data: { ...this.snap.data, challenges: next } })
    return true
  }

  /** Mark the close-out of a completed challenge as seen, so it shows once. */
  async acknowledgeChallengeCloseout(id: string, today: DateKey) {
    const d = this.snap.data
    const c = d.challenges.find((x) => x.id === id)
    if (!c || !c.completedAt || c.closeoutSeenAt) return
    const next: Challenge = { ...c, closeoutSeenAt: today }
    await this.db.challenges.put(next)
    this.commit({ data: { ...d, challenges: d.challenges.map((x) => x.id === id ? next : x) } })
    // The close-out is the ceremony for this badge, so it is not celebrated a second time.
    await this.markRewardsSeen({ badges: ['first-challenge'] })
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

  /** Save Season metadata and membership links atomically, then reconcile date-based auto-archives. */
  async saveSeasonWithHabits(season: Season, habitIds: string[], today: DateKey) {
    const d = this.snap.data
    const ids = [...new Set(habitIds)]
    const selected = d.habits.filter((h) => ids.includes(h.id))
    if (selected.length !== ids.length || selected.some((h) => h.archivedAt)) throw new Error('Only existing active habits can be attached.')
    if (selected.some((h) => h.seasonId && h.seasonId !== season.id)) throw new Error('A habit can belong to only one Season. Unassign it from its current Season first.')
    // Archived members remain part of the Season's history and are never silently detached by editing it.
    const archivedMemberIds = d.habits.filter((h) => h.archivedAt && h.seasonId === season.id).map((h) => h.id)
    const nextIds = [...new Set([...ids, ...archivedMemberIds])]
    const nextSeason = { ...season, habitIds: nextIds, ...(season.endsAt >= today ? { closeoutSeenAt: undefined } : {}) }
    const nextSeasons = d.seasons.some((s) => s.id === season.id)
      ? d.seasons.map((s) => s.id === season.id ? nextSeason : s)
      : [...d.seasons, nextSeason]
    const nextHabits = d.habits.map((h) => {
      if (nextIds.includes(h.id)) return { ...h, seasonId: season.id }
      if (h.seasonId === season.id) return { ...h, seasonId: undefined, archiveAtSeasonEnd: false, seasonAutoArchive: undefined }
      return h
    })
    await this.db.transaction('rw', [this.db.habits, this.db.seasons], async () => {
      await this.db.seasons.put(nextSeason)
      await this.db.habits.bulkPut(nextHabits.filter((h, i) => h !== d.habits[i]))
    })
    this.commit({ data: { ...d, seasons: nextSeasons, habits: nextHabits } })
    await this.reconcileSeasonLifecycle(today)
  }

  async acknowledgeSeasonCloseout(seasonId: string, today: DateKey) {
    const d = this.snap.data
    const season = d.seasons.find((s) => s.id === seasonId)
    if (!season || season.endsAt >= today || season.closeoutSeenAt) return
    const next = { ...season, closeoutSeenAt: today }
    await this.db.seasons.put(next)
    this.commit({ data: { ...d, seasons: d.seasons.map((s) => s.id === seasonId ? next : s) } })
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
  /** Exact copy of a day's log, for Undo. */
  snapshotLog(h: Habit, key: DateKey): Log | undefined {
    const l = this.logOf(h.id, key)
    return l ? { ...l, items: l.items ? [...l.items] : undefined } : undefined
  }
  /** Put a day's log back exactly as it was (undefined = there was none). */
  restoreLog(h: Habit, key: DateKey, prev: Log | undefined) {
    const logs = this.snap.data.logs.filter((l) => !(l.habitId === h.id && l.date === key))
    if (!prev || isEmptyLog(prev)) {
      this.commit({ data: { ...this.snap.data, logs } })
      this.save(() => this.db.logs.delete([h.id, key]))
    } else {
      this.commit({ data: { ...this.snap.data, logs: [...logs, prev] } })
      this.save(() => this.db.logs.put(prev))
    }
  }
  /** Finish a habit in one move, whatever its kind (used by swipe-to-complete). */
  completeHabit(h: Habit, key: DateKey, nowMs: number) {
    if (h.type === 'timer') {
      if (this.snap.timer?.habitId === h.id && this.snap.timer.date === key) this.pauseTimer(nowMs)
      // A countdown only counts as done once its target time is logged, so credit the full target.
      this.writeLog(h, key, (l) => ({ ...l, done: true, seconds: Math.max(l.seconds ?? 0, h.timerMode === 'stopwatch' ? 0 : h.minutes * 60), skipped: false }))
      return
    }
    this.writeLog(h, key, (l) => {
      if (h.type === 'count') return { ...l, value: Math.max(l.value ?? 0, h.goal), skipped: false }
      if (h.type === 'checklist') return { ...l, items: itemsForDay(h, key).map((i) => i.id), skipped: false }
      return { ...l, done: true, skipped: false }
    })
  }
  /** Push a habit later today. `hour` undefined clears the snooze. */
  setSnooze(h: Habit, key: DateKey, hour: number | undefined) {
    this.writeLog(h, key, (l) => ({ ...l, snoozedTo: hour }))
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
  /**
   * Replaces everything with a restored backup. Saves first, then shows it, so a failed save never leaves the
   * screen ahead of the database. Returns what was there before (for Undo), or null when the save failed.
   */
  async restoreFromBackup(incoming: Data): Promise<Data | null> {
    const previous = this.snap.data
    // A backup from before Pass 9 has no reward markers; what it holds counts as already seen, so a restore never replays ceremonies.
    const data = await seededRewards(incoming)
    try { await replaceAll(this.db, data); await this.db.kv.delete('timer') } catch (e) { this.onError(e); return null }
    this.commit({ data, timer: null })
    return previous
  }
  /** Starts history again from `today` (see domain/freshStart). Saves first. Returns false when nothing changed. */
  async freshStart(today: DateKey): Promise<boolean> {
    const data = freshStart(this.snap.data, today)
    try { await replaceAll(this.db, data); await this.db.kv.delete('timer') } catch (e) { this.onError(e); return false }
    this.commit({ data, timer: null })
    return true
  }
  /** Erases habits, history, notes, Seasons, challenges and settings. Returns false when the save failed and nothing changed. */
  async eraseAll(storage: Pick<Storage, 'removeItem'> | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined): Promise<boolean> {
    const empty = await seededRewards(emptyData())
    try { await replaceAll(this.db, empty, 'clear'); await this.db.kv.delete('timer') } catch (e) { this.onError(e); return false }
    this.commit({ data: empty, timer: null })
    for (const k of DEVICE_KEYS) { try { storage?.removeItem(k) } catch { /* storage unavailable */ } }
    return true
  }
  /**
   * Finishes setup: adds the chosen starter habits and saves the name (and intention) and the onboarded flag in one go.
   * Saves first, then shows it, so a failed save leaves the screen and the database as they were. Returns false on failure.
   * Habits are added after any that exist, so "Replay setup" never reorders or removes anything.
   */
  async completeOnboarding(input: { name: string; intention?: string; habits: Habit[] }): Promise<boolean> {
    const cur = this.snap.data
    const base = cur.habits.reduce((n, h) => Math.max(n, h.order + 1), 0)
    const added = input.habits.map((h, i) => ({ ...h, order: base + i }))
    const name = input.name.trim().slice(0, 40)
    const intention = input.intention?.trim().slice(0, 200)
    const settings: Settings = { ...cur.settings, name: name || cur.settings.name, onboarded: true, ...(intention ? { intention } : {}) }
    try {
      await this.db.transaction('rw', this.db.habits, this.db.kv, async () => {
        await this.db.habits.bulkPut(added)
        await this.db.kv.put({ key: 'settings', value: settings })
      })
    } catch (e) { this.onError(e); return false }
    const habits = [...cur.habits, ...added].sort((a, b) => a.order - b.order)
    this.commit({ data: { ...cur, habits, settings } })
    return true
  }
  /**
   * Records that badges and/or a level have been shown. Badges are added to what is already recorded; the level only ever goes up.
   * Does nothing while no markers exist yet: marking one badge then would make every other earned badge look new.
   */
  async markRewardsSeen(seen: { badges?: string[]; level?: number }) {
    const cur = this.snap.data.settings.rewards
    if (!cur) return
    const badgesSeen = [...new Set([...cur.badgesSeen, ...(seen.badges ?? [])])]
    const levelSeen = Math.max(cur.levelSeen, Math.floor(seen.level ?? 0))
    if (badgesSeen.length === cur.badgesSeen.length && levelSeen === cur.levelSeen) return
    await this.updateSettings({ rewards: { badgesSeen, levelSeen } })
  }
  /** Takes in the merged result of a sync. The screen updates at once; the database follows in the same order as other writes. */
  async applySynced(data: Data, resetAt?: number): Promise<void> {
    // A running timer cannot outlive its habit, or a Fresh start made after it began.
    const timer = this.snap.timer
    const orphaned = !!timer && (!data.habits.some((h) => h.id === timer.habitId) || (resetAt !== undefined && timer.startedAt <= resetAt))
    this.commit(orphaned ? { data, timer: null } : { data })
    await replaceAll(this.db, data).then(async () => { if (orphaned) await this.db.kv.delete('timer') }).catch(this.onError)
  }
  async updateSettings(patch: Partial<Settings>) {
    const settings = { ...this.snap.data.settings, ...patch }
    this.commit({ data: { ...this.snap.data, settings } })
    this.save(() => this.db.kv.put({ key: 'settings', value: settings }))
  }

  /** Turns the old today-and-tomorrow list into task records, once. Ids are kept, so two devices agree. */
  async movePlanToTasks(today: DateKey) {
    const plan = this.snap.data.settings.plan
    if (!plan?.length) return
    const have = new Set((this.snap.data.tasks ?? []).map((t) => t.id))
    // Saved before the old list is cleared, so a closed app never loses one.
    for (const t of liveTasks(plan, today)) {
      if (have.has(t.id)) continue
      await this.saveTask({ id: t.id, title: t.title, date: t.date, level: 'normal', repeat: 'none', day: Number(t.date.slice(8)), ...(t.time ? { time: t.time } : {}), ...(t.done ? { done: true } : {}) })
    }
    await this.updateSettings({ plan: [] })
  }

  /** Adds or changes a scheduled task. */
  async saveTask(task: ScheduledTask) {
    await this.db.tasks.put(task)
    const tasks = this.snap.data.tasks ?? []
    this.commit({ data: { ...this.snap.data, tasks: [...tasks.filter((t) => t.id !== task.id), task] } })
  }

  async removeTask(id: string) {
    await this.db.tasks.delete(id)
    this.commit({ data: { ...this.snap.data, tasks: (this.snap.data.tasks ?? []).filter((t) => t.id !== id) } })
  }

  /** Done. A repeating task also gets its next date. */
  async completeTask(id: string) {
    const task = this.snap.data.tasks?.find((t) => t.id === id)
    if (task) for (const t of complete(task)) await this.saveTask(t)
  }
}

export function useStore(store: Store): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
