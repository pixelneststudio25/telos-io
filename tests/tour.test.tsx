// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Tour, type TourProps } from '../src/app/tour/Tour'
import { readTour, skipTour, startTour } from '../src/lib/tour'
import { tourSteps } from '../src/lib/tourSteps'

beforeEach(() => { localStorage.clear(); vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const show = (over: Partial<TourProps> = {}) => {
  const onTab = vi.fn()
  const view = render(<Tour screen="today" leagues onTab={onTab} settleMs={0} {...over} />)
  act(() => { vi.advanceTimersByTime(1) })
  return { onTab, view }
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('the tour', () => {
  it('has eight steps, seven without Leagues, and ends on Search', () => {
    expect(tourSteps(true)).toHaveLength(8)
    expect(tourSteps(false)).toHaveLength(7)
    expect(tourSteps(false).at(-1)?.anchor).toBe('search')
  })
  it('saves its place, restarts on replay and stops when skipped', () => {
    expect(startTour({ replay: true })).toEqual({ active: true, at: 0, replay: true })
    skipTour()
    expect(readTour()?.active).toBe(false)
    localStorage.setItem('telos.tour', 'nonsense')
    expect(readTour()).toBeNull()
  })
  it('moves with Next and Back', () => {
    startTour()
    show()
    expect(screen.getByText('1 of 8')).toBeTruthy()
    press('Next')
    expect(readTour()?.at).toBe(1)
    press('Back')
    expect(screen.getByText('1 of 8')).toBeTruthy()
  })
  it('offers the practice habit, which only changes itself', () => {
    startTour()
    show()
    press('Try it')
    press('Tick practice habit')
    expect(screen.getByText(/how a win feels/)).toBeTruthy()
  })
  it('asks for the tab of the saved step and ends on Skip', () => {
    startTour()
    localStorage.setItem('telos.tour', JSON.stringify({ active: true, at: 2 }))
    const onEnd = vi.fn()
    const { onTab } = show({ screen: 'habits', onEnd })
    expect(onTab).toHaveBeenCalledWith('habits')
    press('Skip')
    expect(onEnd).toHaveBeenCalled()
  })
})
