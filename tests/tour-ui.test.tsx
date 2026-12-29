// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Tour, type TourProps } from '../src/app/tour/Tour'
import { claimSessionPrompt, resetSessionPromptForTests, sessionPromptFree } from '../src/lib/sessionPrompt'
import { completeTourStep, readTour, startTour } from '../src/lib/tour'

const RECT = { top: 300, left: 20, width: 200, height: 56, right: 220, bottom: 356, x: 20, y: 300, toJSON: () => ({}) }
const ZERO = { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }

/** jsdom has no layout, so anything carrying data-tour reports a real box. */
beforeEach(() => {
  resetSessionPromptForTests()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return (this.hasAttribute('data-tour') ? RECT : ZERO) as DOMRect })
})
afterEach(() => { cleanup(); document.body.innerHTML = ''; document.documentElement.removeAttribute('data-sheet-open'); vi.restoreAllMocks() })

const addAnchor = (id: string, tag: 'button' | 'li' = 'button') => {
  const el = document.createElement(tag)
  el.setAttribute('data-tour', id)
  el.textContent = id
  document.body.appendChild(el)
  return el
}
const props = (p: Partial<TourProps> = {}): TourProps => ({ screen: 'today', doneToday: 0, adding: false, reward: 'balanced', settleMs: 0, holdMs: 0, ...p })
const mount = (p: Partial<TourProps> = {}) => render(<Tour {...props(p)} />)
const card = () => screen.queryByTestId('tour-card')

describe('Tour marks', () => {
  it('draws the first mark around the real control, with its position and words', async () => {
    startTour(); addAnchor('complete', 'li')
    mount()
    expect(await screen.findByTestId('tour-card')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Tap the circle' })).toBeTruthy()
    expect(screen.getByText('1 of 7')).toBeTruthy()
    expect(screen.getByText('When a habit is done, tap its circle. That’s your first win.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Skip step' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Skip tour' })).toBeTruthy()
  })
  it('announces the mark in a polite live region and never moves focus', async () => {
    startTour(); addAnchor('complete', 'li')
    const input = document.createElement('input'); document.body.appendChild(input); input.focus()
    mount()
    await screen.findByTestId('tour-card')
    const live = document.querySelector('[role="status"][aria-live="polite"]')!
    expect(live.textContent).toBe('Tour, step 1 of 7. Tap the circle. When a habit is done, tap its circle. That’s your first win.')
    expect(document.activeElement).toBe(input)
  })
  it('never blocks a touch: the dim layer ignores them and only the card takes them', async () => {
    startTour(); addAnchor('complete', 'li')
    mount()
    await screen.findByTestId('tour-card')
    expect(screen.getByTestId('tour').className).toContain('pointer-events-none')
    expect(screen.getByTestId('tour-card').className).toContain('pointer-events-auto')
  })
  it('shows nothing when the control is not on screen, is disabled, or is hidden', async () => {
    startTour()
    const { rerender } = mount()
    await new Promise((r) => setTimeout(r, 30))
    expect(card()).toBeNull()
    const el = addAnchor('complete', 'li')
    rerender(<Tour {...props()} />)
    await screen.findByTestId('tour-card')
    cleanup(); document.body.innerHTML = ''
    startTour()
    const b = addAnchor('complete') as HTMLButtonElement; b.disabled = true
    mount(); await new Promise((r) => setTimeout(r, 30)); expect(card()).toBeNull()
    cleanup(); document.body.innerHTML = ''
    startTour()
    const wrap = document.createElement('div'); wrap.setAttribute('aria-hidden', 'true'); document.body.appendChild(wrap)
    const hidden = document.createElement('button'); hidden.setAttribute('data-tour', 'complete'); wrap.appendChild(hidden)
    mount(); await new Promise((r) => setTimeout(r, 30)); expect(card()).toBeNull()
    void el
  })
  it('stays away while a sheet is open and returns when it closes', async () => {
    startTour(); addAnchor('complete', 'li')
    document.documentElement.setAttribute('data-sheet-open', '')
    mount()
    await new Promise((r) => setTimeout(r, 30))
    expect(card()).toBeNull()
    act(() => { document.documentElement.removeAttribute('data-sheet-open') })
    await screen.findByTestId('tour-card')
  })
  it('stays away while something full-screen the tour cannot see is open', async () => {
    startTour(); addAnchor('complete', 'li')
    const { rerender } = mount({ blocked: true })
    await new Promise((r) => setTimeout(r, 30))
    expect(card()).toBeNull()
    rerender(<Tour {...props({ blocked: false })} />)
    await screen.findByTestId('tour-card')
  })
  it('tells the shell when a mark is on screen and when it is not', async () => {
    startTour(); addAnchor('complete', 'li')
    const onVisible = vi.fn()
    const { unmount } = mount({ onVisible })
    await screen.findByTestId('tour-card')
    await waitFor(() => expect(onVisible).toHaveBeenLastCalledWith(true))
    unmount()
    expect(onVisible).toHaveBeenLastCalledWith(false)
  })
})

describe('Tour actions', () => {
  it('finishes "tap the circle" when a habit gets done, however it was done', async () => {
    startTour(); addAnchor('complete', 'li')
    const { rerender } = mount()
    await screen.findByTestId('tour-card')
    rerender(<Tour {...props({ doneToday: 1 })} />)
    await waitFor(() => expect(readTour()?.done).toEqual(['complete']))
    await waitFor(() => expect(card()).toBeNull())
  })
  it('then points at Add, and finishes it when the Add sheet opens', async () => {
    startTour(); addAnchor('complete', 'li'); addAnchor('add')
    const { rerender } = mount()
    await screen.findByTestId('tour-card')
    rerender(<Tour {...props({ doneToday: 1 })} />)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Add anything else' })).toBeTruthy())
    expect(screen.getByText('2 of 7')).toBeTruthy()
    rerender(<Tour {...props({ doneToday: 1, adding: true })} />)
    await waitFor(() => expect(readTour()?.done).toEqual(['complete', 'add']))
  })
  it('holds the Add mark back after the first completion so it never covers the Undo toast', async () => {
    startTour(); addAnchor('complete', 'li'); addAnchor('add')
    const { rerender } = mount({ holdMs: 400 })
    await screen.findByTestId('tour-card')
    rerender(<Tour {...props({ doneToday: 1, holdMs: 400 })} />)
    await new Promise((r) => setTimeout(r, 120))
    expect(card()).toBeNull()
    await screen.findByRole('heading', { name: 'Add anything else' }, { timeout: 1500 })
  })
  it('counts a habit that was already done when the first mark would have appeared', async () => {
    startTour(); addAnchor('complete', 'li')
    mount({ doneToday: 2 })
    await waitFor(() => expect(readTour()?.done).toContain('complete'))
  })
  it('finishes a "click" mark when the highlighted control is tapped, and lets the tap through', async () => {
    startTour()
    const btn = addAnchor('select') as HTMLButtonElement
    const onClick = vi.fn(); btn.addEventListener('click', onClick)
    mount({ screen: 'habits' })
    expect(await screen.findByRole('heading', { name: 'Change several at once' })).toBeTruthy()
    fireEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(readTour()?.done).toEqual(['select']))
    await waitFor(() => expect(card()).toBeNull())
  })
  it('ignores a tap somewhere else', async () => {
    startTour(); addAnchor('select')
    const other = document.createElement('button'); document.body.appendChild(other)
    mount({ screen: 'habits' })
    await screen.findByTestId('tour-card')
    fireEvent.click(other)
    expect(readTour()?.done).toEqual([])
    expect(card()).toBeTruthy()
  })
  it('Skip step finishes that mark only', async () => {
    startTour(); addAnchor('select')
    mount({ screen: 'habits' })
    fireEvent.click(await screen.findByRole('button', { name: 'Skip step' }))
    expect(readTour()).toEqual({ active: true, done: ['select'] })
  })
  it('Skip tour ends it for good and tells the shell', async () => {
    startTour(); addAnchor('select')
    const onEnd = vi.fn()
    mount({ screen: 'habits', onEnd })
    fireEvent.click(await screen.findByRole('button', { name: 'Skip tour' }))
    expect(readTour()?.active).toBe(false)
    await waitFor(() => expect(onEnd).toHaveBeenCalled())
    expect(card()).toBeNull()
  })
  it('ends by itself after the last mark', async () => {
    startTour(); for (const id of ['complete', 'add', 'theme', 'plan', 'select', 'challenges'] as const) completeTourStep(id)
    const btn = addAnchor('reminders'); const onEnd = vi.fn()
    mount({ screen: 'you', onEnd })
    expect(await screen.findByText('7 of 7')).toBeTruthy()
    fireEvent.click(btn)
    await waitFor(() => expect(onEnd).toHaveBeenCalled())
    expect(readTour()?.active).toBe(false)
  })
  it('Escape hides a mark until the next visit to its screen', async () => {
    startTour(); addAnchor('select')
    const { rerender } = mount({ screen: 'habits' })
    await screen.findByTestId('tour-card')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(card()).toBeNull())
    expect(readTour()?.done).toEqual([])
    rerender(<Tour {...props({ screen: 'today' })} />)
    rerender(<Tour {...props({ screen: 'habits' })} />)
    await screen.findByTestId('tour-card')
  })
  it('only shows the mark that belongs to the screen the person is on', async () => {
    startTour(); addAnchor('select'); addAnchor('reminders')
    mount({ screen: 'you' })
    expect(await screen.findByRole('heading', { name: 'Set your reminders' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Change several at once' })).toBeNull()
  })
})

describe('Tour and the one-interruption rule', () => {
  it('the first mark takes the session, so the install offer has to wait', async () => {
    startTour(); addAnchor('complete', 'li')
    expect(sessionPromptFree()).toBe(true)
    mount()
    await screen.findByTestId('tour-card')
    expect(sessionPromptFree()).toBe(false)
  })
  it('does not appear in a session something else already interrupted, and waits for the next one', async () => {
    startTour(); addAnchor('complete', 'li')
    claimSessionPrompt()
    mount()
    await new Promise((r) => setTimeout(r, 40))
    expect(card()).toBeNull()
    expect(readTour()).toEqual({ active: true, done: [] })
  })
  it('later marks do not need a free session', async () => {
    startTour(); completeTourStep('complete'); addAnchor('select')
    claimSessionPrompt()
    mount({ screen: 'habits' })
    expect(await screen.findByRole('heading', { name: 'Change several at once' })).toBeTruthy()
  })
  it('a replay started from About does not need a free session either', async () => {
    startTour({ replay: true }); addAnchor('complete', 'li')
    claimSessionPrompt()
    mount()
    expect(await screen.findByTestId('tour-card')).toBeTruthy()
  })
})
