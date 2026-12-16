import { derivedBadges } from '../src/domain/badges'
import { ceremonyPlan, displayLevel, levelFor, levelProgress, levelThreshold, levelView, pendingRewards, seedRewards, totalCompletions, withSeededRewards } from '../src/domain/rewards'
import type { Log } from '../src/domain/types'
import { dataWith, doneLogs, habit, item, skipLogs, span } from './helpers'

const TODAY = '2026-12-10'

describe('levels', () => {
  it('starts at level 0 and moves up at 10, 30, 60, 100 and 150 completions', () => {
    expect([0, 9, 10, 29, 30, 59, 60, 99, 100, 149, 150].map(levelFor)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5])
    expect([levelFor(549), levelFor(550)]).toEqual([9, 10])
  })
  it('has thresholds 10, 30, 60, 100, 150', () => {
    expect([1, 2, 3, 4, 5].map(levelThreshold)).toEqual([10, 30, 60, 100, 150])
  })
  it('lands exactly on each boundary, for 200 levels', () => {
    for (let n = 1; n <= 200; n++) {
      expect(levelFor(levelThreshold(n) - 1)).toBe(n - 1)
      expect(levelFor(levelThreshold(n))).toBe(n)
    }
  })
  it('never goes down as the total grows', () => {
    let last = 0
    for (let t = 0; t <= 3000; t++) { const l = levelFor(t); expect(l).toBeGreaterThanOrEqual(last); last = l }
  })
  it('treats nonsense totals as level 0', () => {
    expect([-5, Number.NaN, Number.POSITIVE_INFINITY * -1].map(levelFor)).toEqual([0, 0, 0])
  })
  it('reports progress inside a level', () => {
    expect(levelProgress(0)).toEqual({ level: 0, into: 0, needed: 10 })
    expect(levelProgress(4)).toEqual({ level: 0, into: 4, needed: 10 })
    expect(levelProgress(10)).toEqual({ level: 1, into: 0, needed: 20 })
    expect(levelProgress(29)).toEqual({ level: 1, into: 19, needed: 20 })
    expect(levelProgress(30)).toEqual({ level: 2, into: 0, needed: 30 })
  })
})

describe('totalCompletions', () => {
  it('counts a day when the habit counts as done, whatever its type', () => {
    const data = dataWith({
      habits: [
        habit({ id: 'd' }),
        habit({ id: 'c', type: 'count', goal: 3 }),
        habit({ id: 't', type: 'timer', minutes: 10, timerMode: 'countdown' }),
        habit({ id: 'k', type: 'checklist', items: [item('a'), item('b')] }),
      ],
      logs: [
        { habitId: 'd', date: '2026-12-01', done: true },
        { habitId: 'c', date: '2026-12-01', done: false, value: 3 },
        { habitId: 't', date: '2026-12-01', done: false, seconds: 600 },
        { habitId: 'k', date: '2026-12-01', done: false, items: ['a', 'b'] },
      ],
    })
    expect(totalCompletions(data)).toBe(4)
  })
  it('does not count partial work, skips or open days', () => {
    const data = dataWith({
      habits: [habit({ id: 'c', type: 'count', goal: 3 }), habit({ id: 'k', type: 'checklist', items: [item('a'), item('b')] }), habit({ id: 'd' })],
      logs: [
        { habitId: 'c', date: '2026-12-01', done: false, value: 2 },
        { habitId: 'k', date: '2026-12-01', done: false, items: ['a'] },
        { habitId: 'd', date: '2026-12-01', done: false },
        ...skipLogs('d', '2026-12-02'),
        { habitId: 'd', date: '2026-12-03', done: true, skipped: true },
      ],
    })
    expect(totalCompletions(data)).toBe(0)
  })
  it('does not count a Shield day', () => {
    const data = dataWith({ habits: [habit({ id: 'd' })], shields: [{ habitId: 'd', date: '2026-12-01' }] })
    expect(totalCompletions(data)).toBe(0)
  })
  it('counts weekly-target habits on the days they were done', () => {
    const data = dataWith({ habits: [habit({ id: 'w', weeklyTarget: 3 })], logs: doneLogs('w', '2026-12-01', '2026-12-03') })
    expect(totalCompletions(data)).toBe(2)
  })
  it('counts archived habits and ignores logs whose habit is gone', () => {
    const data = dataWith({ habits: [habit({ id: 'old', archivedAt: '2026-12-05' })], logs: [...doneLogs('old', '2026-12-01', '2026-12-02'), ...doneLogs('gone', '2026-12-01')] })
    expect(totalCompletions(data)).toBe(2)
  })
})

describe('the level shown', () => {
  const ten = span('2026-11-01', '2026-11-10')
  it('is the derived level, and never lower than the level already shown', () => {
    const data = dataWith({ habits: [habit({ id: 'a' })], logs: doneLogs('a', ...ten) })
    expect(displayLevel(data)).toBe(1)
    const afterDelete = dataWith({ settings: { ...data.settings, rewards: { badgesSeen: [], levelSeen: 1 } } })
    expect(totalCompletions(afterDelete)).toBe(0)
    expect(displayLevel(afterDelete)).toBe(1)
  })
})

describe('pending rewards', () => {
  const base = () => dataWith({ habits: [habit({ id: 'h1' })], logs: doneLogs('h1', '2026-12-01') })

  it('has nothing pending until markers exist', () => {
    expect(pendingRewards(base(), TODAY)).toEqual({ badges: [], level: null })
  })
  it('seeds markers from what is already earned, so nothing old is pending', () => {
    const data = withSeededRewards(base(), TODAY)
    expect(data.settings.rewards?.badgesSeen).toContain('first-perfect-day')
    expect(pendingRewards(data, TODAY)).toEqual({ badges: [], level: null })
  })
  it('seeds an empty account with nothing, so the first win afterwards is pending', () => {
    const empty = withSeededRewards(dataWith({ habits: [habit({ id: 'h1' })] }), TODAY)
    expect(empty.settings.rewards).toEqual({ badgesSeen: [], levelSeen: 0 })
    const later = { ...empty, logs: doneLogs('h1', '2026-12-01') }
    expect(pendingRewards(later, TODAY).badges).toEqual(['first-perfect-day'])
  })
  it('reports a new level only when it is above the one shown', () => {
    const logs: Log[] = doneLogs('h1', ...span('2026-11-01', '2026-11-10'))
    const seen0 = dataWith({ habits: [habit({ id: 'h1' })], logs, settings: { ...dataWith().settings, rewards: { badgesSeen: derivedBadges(dataWith({ habits: [habit({ id: 'h1' })], logs }), TODAY).earned.map((b) => b.id), levelSeen: 0 } } })
    expect(pendingRewards(seen0, TODAY)).toEqual({ badges: [], level: 1 })
    const seen1 = { ...seen0, settings: { ...seen0.settings, rewards: { ...seen0.settings.rewards!, levelSeen: 1 } } }
    expect(pendingRewards(seen1, TODAY).level).toBeNull()
  })
  it('ignores badge ids it does not know', () => {
    const data = withSeededRewards(base(), TODAY)
    const withExtra = { ...data, settings: { ...data.settings, rewards: { ...data.settings.rewards!, badgesSeen: [...data.settings.rewards!.badgesSeen, 'streak-9000'] } } }
    expect(pendingRewards(withExtra, TODAY)).toEqual({ badges: [], level: null })
  })
  it('keeps data that already has markers exactly as it is', () => {
    const marked = { ...base(), settings: { ...base().settings, rewards: { badgesSeen: [], levelSeen: 0 } } }
    expect(withSeededRewards(marked, TODAY)).toBe(marked)
  })
  it('seedRewards matches what derivedBadges and the level say', () => {
    const data = base()
    expect(seedRewards(data, TODAY)).toEqual({ badgesSeen: derivedBadges(data, TODAY).earned.map((b) => b.id), levelSeen: levelFor(totalCompletions(data)) })
  })
})

describe('ceremonyPlan', () => {
  const pending = (...badges: Parameters<typeof ceremonyPlan>[0]['badges']) => ({ badges, level: null })

  it('leads with the latest badge in the fixed order and lists the others', () => {
    const plan = ceremonyPlan(pending('streak-7', 'first-perfect-day', 'first-perfect-week'), 'balanced')
    expect(plan.show).toEqual(['first-perfect-day', 'first-perfect-week', 'streak-7'])
    expect(plan.headline).toBe('streak-7')
    expect(plan.also).toEqual(['first-perfect-day', 'first-perfect-week'])
    expect(plan.silent).toEqual([])
  })
  it('shows a single badge with nothing under it', () => {
    expect(ceremonyPlan(pending('first-season'), 'full')).toEqual({ show: ['first-season'], silent: [], headline: 'first-season', also: [] })
  })
  it('never shows anything in Quiet: the badges are only marked as seen', () => {
    const plan = ceremonyPlan(pending('first-perfect-day', 'streak-7'), 'quiet')
    expect(plan).toEqual({ show: [], silent: ['first-perfect-day', 'streak-7'], headline: null, also: [] })
  })
  it('leaves the first challenge to its close-out sheet', () => {
    expect(ceremonyPlan(pending('first-challenge'), 'balanced')).toEqual({ show: [], silent: [], headline: null, also: [] })
    expect(ceremonyPlan(pending('first-challenge'), 'quiet').silent).toEqual([])
    expect(ceremonyPlan(pending('first-challenge', 'streak-7'), 'balanced').show).toEqual(['streak-7'])
  })
  it('does nothing when nothing is pending', () => {
    expect(ceremonyPlan(pending(), 'balanced')).toEqual({ show: [], silent: [], headline: null, also: [] })
  })
})

describe('levelView', () => {
  const nov = (n: number) => span('2026-11-01', `2026-11-${String(n).padStart(2, '0')}`)
  const withDone = (n: number, levelSeen?: number) => dataWith({ habits: [habit({ id: 'a' })], logs: n ? doneLogs('a', ...nov(n)) : [], ...(levelSeen === undefined ? {} : { settings: { ...dataWith().settings, rewards: { badgesSeen: [], levelSeen } } }) })

  it('starts at level 0, with 10 completions to go', () => {
    expect(levelView(withDone(0))).toEqual({ level: 0, into: 0, needed: 10 })
  })
  it('sits exactly on a boundary at the start of the next level', () => {
    expect(levelView(withDone(10))).toEqual({ level: 1, into: 0, needed: 20 })
  })
  it('counts progress inside a level', () => {
    expect(levelView(withDone(15))).toEqual({ level: 1, into: 5, needed: 20 })
  })
  it('keeps the level already shown after logs are deleted, and reads 0 of N rather than going negative', () => {
    expect(levelView(withDone(0, 3))).toEqual({ level: 3, into: 0, needed: 40 })
    expect(levelView(withDone(12, 3))).toEqual({ level: 3, into: 0, needed: 40 })
  })
})
