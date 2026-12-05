import { describe, expect, it } from 'vitest'
import { daysBetween, makePause, pauseStatus, resumePause } from '../src/app/you/pause'

const T = '2026-12-05'

describe('pause helpers', () => {
  it('reads the status of a stored range', () => {
    expect(pauseStatus(undefined, T)).toBe('off')
    expect(pauseStatus({ from: '2026-12-06' }, T)).toBe('scheduled')
    expect(pauseStatus({ from: '2026-12-01' }, T)).toBe('active')
    expect(pauseStatus({ from: '2026-12-01', to: '2026-12-05' }, T)).toBe('active')
    expect(pauseStatus({ from: '2026-12-01', to: '2026-12-04' }, T)).toBe('ended')
  })
  it('never builds an inverted range', () => {
    expect(makePause('2026-12-05')).toEqual({ from: '2026-12-05' })
    expect(makePause('2026-12-05', '2026-12-01')).toEqual({ from: '2026-12-05', to: '2026-12-05' })
    expect(makePause('2026-12-05', '2026-12-09')).toEqual({ from: '2026-12-05', to: '2026-12-09' })
  })
  it('resume keeps days already paused and removes a pause that covered nothing', () => {
    expect(resumePause({ from: '2026-12-01' }, T)).toEqual({ from: '2026-12-01', to: '2026-12-04' })
    expect(resumePause({ from: '2026-12-01', to: '2026-12-20' }, T)).toEqual({ from: '2026-12-01', to: '2026-12-04' })
    expect(resumePause({ from: T }, T)).toBeUndefined()
    expect(resumePause({ from: '2026-12-10' }, T)).toBeUndefined()
  })
  it('counts days inclusively, across a month end', () => {
    expect(daysBetween('2026-12-05', '2026-12-05')).toBe(1)
    expect(daysBetween('2026-11-29', '2026-12-02')).toBe(4)
  })
})
