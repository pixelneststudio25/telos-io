import { describe, expect, it } from 'vitest'
import { leagueRounds, standings } from '../src/domain/leagueScore'
import { dataWith, doneLogs, habit } from './helpers'

const league = { starts_on: '2027-01-04', weeks: 1, min_active: 4, ended_on: null }
const week = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']

describe('league scoring', () => {
  const h = habit({ id: 'a', createdAt: '2027-01-01' })
  it('counts each active day as at least 10', () => {
    const data = dataWith({ habits: [h], logs: doneLogs('a', ...week) })
    expect(leagueRounds(data, league, '2027-01-04', '2027-01-10')).toEqual([{ round: 1, completed: 7, counted: 70, active_days: 7, needed: 4 }])
  })
  it('does not charge for days still ahead', () => {
    const data = dataWith({ habits: [h], logs: doneLogs('a', ...week.slice(0, 1)) })
    expect(leagueRounds(data, league, '2027-01-04', '2027-01-04')[0]).toMatchObject({ completed: 1, counted: 10 })
  })
  it('charges missing active days once they are gone', () => {
    expect(leagueRounds(dataWith({ habits: [] }), league, '2027-01-04', '2027-01-11')[0]).toMatchObject({ completed: 0, counted: 40 })
  })
  it('ranks by score then habits done, and shares equal places', () => {
    const row = (user_id: string, completed: number, counted: number) => ({ user_id, round: 1, completed, counted, active_days: 1, updated_at: '' })
    expect(standings(['a', 'b', 'c'], [row('a', 5, 10), row('b', 10, 20), row('c', 10, 20)]).map((r) => [r.user_id, r.rank])).toEqual([['b', 1], ['c', 1], ['a', 3]])
  })
})
