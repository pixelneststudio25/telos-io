// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/sound', async (orig) => ({ ...(await orig<typeof import('../src/lib/sound')>()), playSound: vi.fn(() => true) }))

import { LEVEL_UP_MS, LevelUpPill, ROLL_AFTER_MS, SAY_AFTER_MS } from '../src/app/rewards/LevelUpPill'
import { playSound } from '../src/lib/sound'

const roll = () => document.querySelector('[data-testid="level-up"] [aria-hidden="true"] .sr-only')?.textContent
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); Object.defineProperty(navigator, 'vibrate', { value: vi.fn(), configurable: true, writable: true }) })
afterEach(() => { cleanup(); vi.useRealTimers() })

const show = (p: Partial<Parameters<typeof LevelUpPill>[0]> = {}) => {
  const onDone = vi.fn()
  render(<LevelUpPill from={2} to={3} haptics sound onDone={onDone} {...p} />)
  return { onDone }
}

describe('the level-up pill', () => {
  it('is a status line, not a dialog, and tells a screen reader the new level once', () => {
    show()
    act(() => { vi.advanceTimersByTime(SAY_AFTER_MS) })
    expect(screen.getByRole('status').textContent).toContain('You reached level 3')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('starts on the old level and rolls to the new one', () => {
    show()
    expect(roll()).toBe('2')
    act(() => { vi.advanceTimersByTime(ROLL_AFTER_MS + 10) })
    expect(roll()).toBe('3')
  })
  it('goes by itself after a few seconds, once', () => {
    const { onDone } = show()
    act(() => { vi.advanceTimersByTime(LEVEL_UP_MS - 50) })
    expect(onDone).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(100) })
    expect(onDone).toHaveBeenCalledTimes(1)
  })
  it('goes on a tap', () => {
    const { onDone } = show()
    fireEvent.pointerDown(screen.getByTestId('level-up'))
    expect(onDone).toHaveBeenCalled()
  })
  it('plays the sound and the buzz only when those settings are on', () => {
    show()
    expect(playSound).toHaveBeenCalledWith(true, 'milestone')
    expect(navigator.vibrate).toHaveBeenCalled()
    cleanup(); vi.clearAllMocks()
    show({ haptics: false, sound: false })
    expect(playSound).toHaveBeenCalledWith(false, 'milestone')
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })
  it('does not leave a timer behind when it unmounts early', () => {
    const { onDone } = show()
    cleanup()
    act(() => { vi.advanceTimersByTime(LEVEL_UP_MS * 2) })
    expect(onDone).not.toHaveBeenCalled()
  })
})
