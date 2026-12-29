import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEVICE_KEYS } from '../src/state/store'
import { TOUR_KEY, TOUR_STEP_IDS, clearTour, completeTourStep, readTour, skipTour, startTour, tourActive, type TourState } from '../src/lib/tour'
import { TOUR_STEPS, nextTourStep, tourPosition } from '../src/lib/tourSteps'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })
const active = (done: TourState['done'] = []): TourState => ({ active: true, done })

describe('tour steps', () => {
  it('are the seven agreed marks, in order, with unique ids', () => {
    expect(TOUR_STEPS.map((s) => s.id)).toEqual(['complete', 'add', 'theme', 'plan', 'select', 'challenges', 'reminders'])
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(7)
    expect(TOUR_STEPS.map((s) => s.screen)).toEqual(['today', 'today', 'today', 'today', 'habits', 'progress', 'you'])
  })
  it('use plain words: no exclamation marks, nothing empty', () => {
    for (const s of TOUR_STEPS) {
      expect(s.title.trim().length).toBeGreaterThan(0)
      expect(s.body.trim().length).toBeGreaterThan(0)
      expect(`${s.title} ${s.body}`).not.toContain('!')
    }
  })
  it('match the ids the saved tour knows, in the same order', () => { expect(TOUR_STEPS.map((s) => s.id)).toEqual([...TOUR_STEP_IDS]) })
  it('number from one', () => { expect(TOUR_STEPS.map((s) => tourPosition(s.id))).toEqual([1, 2, 3, 4, 5, 6, 7]) })
})

describe('saved tour', () => {
  it('is absent until something starts it, so existing users see nothing', () => {
    expect(readTour()).toBeNull()
    expect(tourActive()).toBe(false)
  })
  it('starts from the beginning, and a replay is flagged', () => {
    expect(startTour()).toEqual({ active: true, done: [] })
    expect(readTour()).toEqual({ active: true, done: [] })
    expect(startTour({ replay: true })).toEqual({ active: true, done: [], replay: true })
    expect(readTour()?.replay).toBe(true)
  })
  it('records steps once, in the order done', () => {
    startTour()
    expect(completeTourStep('add').done).toEqual(['add'])
    expect(completeTourStep('add').done).toEqual(['add'])
    expect(completeTourStep('complete').done).toEqual(['add', 'complete'])
    expect(readTour()?.done).toEqual(['add', 'complete'])
  })
  it('ends by itself when every step is done', () => {
    startTour()
    for (const s of TOUR_STEPS) completeTourStep(s.id)
    expect(readTour()).toEqual({ active: false, done: TOUR_STEPS.map((s) => s.id) })
    expect(tourActive()).toBe(false)
  })
  it('does nothing for a tour that was never started or is already over', () => {
    expect(completeTourStep('complete')).toEqual({ active: false, done: [] })
    expect(localStorage.getItem(TOUR_KEY)).toBeNull()
    startTour(); skipTour()
    expect(completeTourStep('complete').active).toBe(false)
    expect(readTour()?.done).toEqual(['theme'])
  })
  it('Skip tour ends it for good and keeps what was done', () => {
    startTour(); completeTourStep('complete')
    expect(skipTour()).toEqual({ active: false, done: ['complete', 'theme'] })
    expect(tourActive()).toBe(false)
  })
  it('shows the theme mark once to someone who finished the older tour', () => {
    localStorage.setItem(TOUR_KEY, JSON.stringify({ active: false, done: ['complete', 'add', 'select', 'challenges', 'reminders'] }))
    expect(tourActive()).toBe(true)
    completeTourStep('theme'); completeTourStep('plan')
    expect(tourActive()).toBe(false)
  })
  it('can be cleared', () => { startTour(); clearTour(); expect(readTour()).toBeNull() })
  it('restarts clean on replay, forgetting earlier progress', () => {
    startTour(); completeTourStep('complete'); skipTour()
    startTour({ replay: true })
    expect(readTour()).toEqual({ active: true, done: [], replay: true })
  })
})

describe('reading a damaged save', () => {
  it.each(['not json', '{}', '{"active":"yes","done":[]}', '{"active":true}', '[]', 'null'])('treats %s as no tour', (raw) => {
    localStorage.setItem(TOUR_KEY, raw)
    expect(readTour()).toBeNull()
  })
  it('drops unknown and repeated step ids', () => {
    localStorage.setItem(TOUR_KEY, JSON.stringify({ active: true, done: ['add', 'nope', 'add', 7, 'complete'] }))
    expect(readTour()).toEqual({ active: true, done: ['add', 'complete'] })
  })
  it('survives storage being unavailable: no tour, no throw', () => {
    const blocked = () => { throw new Error('blocked') }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked })
    expect(readTour()).toBeNull()
    expect(tourActive()).toBe(false)
    expect(() => startTour()).not.toThrow()
    expect(() => skipTour()).not.toThrow()
    expect(() => clearTour()).not.toThrow()
  })
})

describe('which step is next', () => {
  it('Today shows "tap the circle" first, and "add" only after it', () => {
    expect(nextTourStep(active(), 'today')?.id).toBe('complete')
    expect(nextTourStep(active(['add']), 'today')?.id).toBe('complete')
    expect(nextTourStep(active(['complete']), 'today')?.id).toBe('add')
    expect(nextTourStep(active(['complete', 'add']), 'today')?.id).toBe('theme')
    expect(nextTourStep(active(['complete', 'add', 'theme']), 'today')?.id).toBe('plan')
    expect(nextTourStep(active(['complete', 'add', 'theme', 'plan']), 'today')).toBeNull()
  })
  it('the other marks wait for their own screen and need nothing before them', () => {
    expect(nextTourStep(active(), 'habits')?.id).toBe('select')
    expect(nextTourStep(active(), 'progress')?.id).toBe('challenges')
    expect(nextTourStep(active(), 'you')?.id).toBe('reminders')
    expect(nextTourStep(active(['select']), 'habits')).toBeNull()
  })
  it('shows nothing once the tour is over', () => {
    for (const screen of ['today', 'habits', 'progress', 'you'] as const) expect(nextTourStep({ active: false, done: [] }, screen)).toBeNull()
  })
})

it('Erase clears the tour with the other device keys', () => { expect(DEVICE_KEYS).toContain(TOUR_KEY) })
