// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Tour, resetTipForTests, type TourProps } from '../src/app/tour/Tour'
import { readTour, skipTour, startTour, tipDue } from '../src/lib/tour'
import { FIRST_TOUR } from '../src/lib/tourSteps'

beforeEach(() => {
  localStorage.clear(); resetTipForTests(); vi.useFakeTimers()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 500, left: 40, width: 80, height: 40 } as DOMRect)
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = '' })

const wait = () => act(() => { vi.advanceTimersByTime(300) })
const show = (over: Partial<TourProps> = {}) => { const view = render(<Tour screen="today" settleMs={0} {...over} />); wait(); wait(); return view }
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const anchor = (name: string) => { const el = document.createElement('button'); el.dataset.tour = name; document.body.appendChild(el) }
const toldAlready = () => { startTour(); skipTour() }

describe('first tour', () => {
  it('is three steps, all on Today, with Next and Back', () => {
    expect(FIRST_TOUR.map((s) => s.screen)).toEqual(['today', 'today', 'today'])
    startTour()
    show()
    press('Next')
    expect(readTour()?.at).toBe(1)
    press('Back')
    expect(screen.getByRole('status', { name: 'Step 1 of 3' })).toBeTruthy()
  })
  it('Skip ends it and leaves the tab tips', () => {
    startTour()
    show()
    press('Skip')
    expect(readTour()?.active).toBe(false)
    expect(tipDue('you')).toBe(true)
  })
})

describe('tab tips', () => {
  it('wait for their control, then show once', () => {
    toldAlready()
    show({ screen: 'you' })
    expect(screen.queryByTestId('tour-card')).toBeNull()
    anchor('reminders')
    wait()
    press('Got it')
    expect(tipDue('you')).toBe(false)
  })
  it('only one per visit to the app', () => {
    toldAlready(); anchor('reminders'); anchor('challenges')
    const view = show({ screen: 'you' })
    press('Got it')
    view.rerender(<Tour screen="progress" settleMs={0} />)
    wait(); wait()
    expect(screen.queryByTestId('tour-card')).toBeNull()
  })
  it('can all be turned off', () => {
    toldAlready(); anchor('reminders')
    show({ screen: 'you' })
    press('Turn off tips')
    expect(tipDue('progress')).toBe(false)
  })
  it('are not shown to people whose tour was saved before tips existed', () => {
    localStorage.setItem('telos.tour', JSON.stringify({ active: false, at: 0 }))
    expect(tipDue('you')).toBe(false)
  })
})
