import { describe, expect, it } from 'vitest'
import { quickTimes } from '../src/domain/plan'

describe('quick reminder times', () => {
  it('offers only times ahead today, and three for tomorrow', () => {
    expect(quickTimes(true, new Date(2026, 11, 29, 14, 2)).map((q) => q.time)).toEqual(['15:05', '18:00'])
    expect(quickTimes(true, new Date(2026, 11, 29, 23, 30))).toEqual([])
    expect(quickTimes(false, new Date(2026, 11, 29, 23, 30))).toHaveLength(3)
  })
})
