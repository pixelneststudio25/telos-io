import { emptyData } from '../src/domain/types'
import { getHabitHeatmap, getHabitMetrics, seasonDayCount, seasonDayLabel } from '../src/domain/habitMetrics'
import { D, habit } from './helpers'


describe('Pass 5 habit detail metrics', () => {
  it('uses scheduled days and excludes global Pause dates from daily completion rate', () => {
    const h = habit({ createdAt: D.mon })
    const data = {
      ...emptyData(),
      habits: [h],
      logs: [
        { habitId: h.id, date: D.mon, done: true },
        { habitId: h.id, date: D.tue, done: true },
        { habitId: h.id, date: '2026-12-03', done: true },
      ],
    }
    data.settings.pause = { from: D.wed, to: D.wed }

    expect(getHabitMetrics(h, data, D.fri)).toMatchObject({ completed: 3, eligible: 4, completionRate: 75, unit: 'days' })
  })

  it('measures weekly-target habits by complete eligible weeks, not daily denominator', () => {
    const h = habit({ createdAt: '2026-11-16', weeklyTarget: 2 })
    const data = {
      ...emptyData(),
      habits: [h],
      logs: [
        { habitId: h.id, date: '2026-11-16', done: true },
        { habitId: h.id, date: '2026-11-17', done: true },
        { habitId: h.id, date: '2026-11-23', done: true },
        { habitId: h.id, date: '2026-11-24', done: true },
      ],
    }

    expect(getHabitMetrics(h, data, D.fri)).toMatchObject({ completed: 2, eligible: 2, completionRate: 100, weeklyStreak: 2, unit: 'weeks' })
  })

  it('does not score a partial first week for a weekly-target habit', () => {
    const h = habit({ createdAt: '2026-11-18', weeklyTarget: 2 })
    const data = {
      ...emptyData(),
      habits: [h],
      logs: [
        { habitId: h.id, date: '2026-11-19', done: true },
        { habitId: h.id, date: '2026-11-20', done: true },
      ],
    }

    expect(getHabitMetrics(h, data, D.fri)).toMatchObject({ completed: 0, eligible: 1, completionRate: null, unit: 'weeks' })
  })

  it('excludes a fully paused week from weekly history', () => {
    const h = habit({ createdAt: '2026-11-09', weeklyTarget: 2 })
    const data = {
      ...emptyData(),
      habits: [h],
      logs: [
        { habitId: h.id, date: '2026-11-09', done: true },
        { habitId: h.id, date: '2026-11-10', done: true },
        { habitId: h.id, date: '2026-11-16', done: true },
        { habitId: h.id, date: '2026-11-17', done: true },
      ],
    }
    data.settings.pause = { from: '2026-11-23', to: '2026-11-29' }

    expect(getHabitMetrics(h, data, D.fri)).toMatchObject({ completed: 2, eligible: 2, completionRate: 100, weeklyStreak: 2, unit: 'weeks' })
  })

  it('scales a weekly target to the eligible days in a partially paused week', () => {
    const h = habit({ createdAt: '2026-11-16', weeklyTarget: 3 })
    const data = {
      ...emptyData(),
      habits: [h],
      logs: [
        { habitId: h.id, date: '2026-11-28', done: true },
        { habitId: h.id, date: '2026-11-29', done: true },
      ],
    }
    data.settings.pause = { from: '2026-11-23', to: '2026-11-27' }

    expect(getHabitMetrics(h, data, D.fri)).toMatchObject({ completed: 1, eligible: 2, completionRate: 50, weeklyStreak: 1, unit: 'weeks' })
  })

  it('distinguishes paused, skipped, future and out-of-range dates in the 84-day heatmap', () => {
    const h = habit({ createdAt: D.mon })
    const data = {
      ...emptyData(),
      habits: [h],
      logs: [
        { habitId: h.id, date: '2026-12-03', done: false, skipped: true },
        { habitId: h.id, date: D.fri, done: true },
      ],
    }
    data.settings.pause = { from: D.wed, to: D.wed }
    const heat = getHabitHeatmap(h, data, D.fri)
    const state = (date: string) => heat.find((item) => item.date === date)?.state

    expect(heat).toHaveLength(84)
    expect(state('2026-11-29')).toBe('unscheduled')
    expect(state(D.wed)).toBe('paused')
    expect(state('2026-12-03')).toBe('skipped')
    expect(state(D.fri)).toBe('done')
    expect(state(D.sat)).toBe('future')
  })

  it('shows neutral rest days after a weekly target has already been met', () => {
    const h = habit({ createdAt: D.mon, weeklyTarget: 2 })
    const data = {
      ...emptyData(),
      habits: [h],
      logs: [
        { habitId: h.id, date: D.tue, done: true },
        { habitId: h.id, date: D.wed, done: true },
      ],
    }
    const heat = getHabitHeatmap(h, data, D.fri)
    const state = (date: string) => heat.find((item) => item.date === date)?.state

    expect(state(D.tue)).toBe('done')
    expect(state(D.wed)).toBe('done')
    expect(state(D.thu)).toBe('rest')
    expect(state(D.fri)).toBe('rest')
  })

  it('does not mark a final partial weekly-target period as missed', () => {
    const h = habit({ createdAt: '2026-11-16', endsAt: '2026-11-25', weeklyTarget: 3 })
    const data = {
      ...emptyData(),
      habits: [h],
      logs: [{ habitId: h.id, date: '2026-11-23', done: true }],
    }
    const heat = getHabitHeatmap(h, data, '2026-11-25')
    const state = (date: string) => heat.find((item) => item.date === date)?.state

    expect(state('2026-11-23')).toBe('done')
    expect(state('2026-11-24')).toBe('open')
    expect(state('2026-11-25')).toBe('open')
  })
})

describe('Pass 5 Season date helpers', () => {
  it('counts both inclusive endpoints and labels today consistently', () => {
    expect(seasonDayCount('2026-12-01', '2026-12-07')).toBe(7)
    expect(seasonDayCount('2026-12-01', '2026-12-30')).toBe(30)
    expect(seasonDayLabel('2026-12-01', '2026-12-07', '2026-12-04')).toBe('Day 4 of 7')
    expect(seasonDayLabel('2026-12-01', '2026-12-07', '2026-11-30')).toBe('Starts in 1 day')
    expect(seasonDayLabel('2026-12-01', '2026-12-07', '2026-12-08')).toBe('Completed')
  })
})
