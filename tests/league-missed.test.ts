import { describe, expect, it } from 'vitest'
import { standings } from '../src/domain/leagueScore'

const season = { starts_on: '2027-01-04', weeks: 2, min_active: 4, ended_on: null, joined: {}, today: '2027-01-14' }
const row = { user_id: 'a', round: 2, completed: 10, counted: 10, active_days: 1, updated_at: 'x' }

describe('weeks never sent', () => {
  it('count as zero against the minimum once closed', () => {
    expect(standings(['a'], [row], season)[0]).toMatchObject({ completed: 10, counted: 50, score: 20, change: null })
  })
  it('are not charged while the week can still be sent', () => {
    expect(standings(['a'], [], { ...season, today: '2027-01-12' })[0].counted).toBe(0)
  })
})
