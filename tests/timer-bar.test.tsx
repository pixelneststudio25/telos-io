// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TimerBar } from '../src/app/today/TimerBar'
import type { Habit, TimerState } from '../src/domain/types'
import { habit } from './helpers'

beforeEach(() => vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'], now: new Date('2026-12-04T09:00:00') }))
afterEach(() => { cleanup(); vi.useRealTimers() })

const timer = (): TimerState => ({ habitId: 'h1', date: '2026-12-04', startedAt: Date.now(), baseSeconds: 0 } as TimerState)
const bar = (h: Habit, over: Partial<Parameters<typeof TimerBar>[0]> = {}) => render(
  <TimerBar habit={h} timer={timer()} log={undefined} onPause={vi.fn()} onAdd={vi.fn()} onFinish={vi.fn()} onTick={() => null} onAutoComplete={vi.fn()} {...over} />)

it('shows the habit and time left, and lifts the Add button and toasts while it is showing', () => {
  const { unmount } = bar(habit({ id: 'h1', name: 'Focus', type: 'timer', minutes: 25 }))
  expect(screen.getByRole('region', { name: 'Focus is running' })).toBeTruthy()
  expect(screen.getByRole('timer').textContent).toContain('25:00')
  expect(document.documentElement.style.getPropertyValue('--lift')).toBe('72px')
  unmount()
  expect(document.documentElement.style.getPropertyValue('--lift')).toBe('')
})

it('counts down from its own tick, and hands a finished countdown to onAutoComplete', () => {
  const h = habit({ id: 'h1', name: 'Focus', type: 'timer', minutes: 25 })
  const onAutoComplete = vi.fn()
  let calls = 0
  bar(h, { onAutoComplete, onTick: () => (++calls >= 2 ? h : null) })
  act(() => { vi.advanceTimersByTime(2000) })
  expect(screen.getByRole('timer').textContent).toContain('24:5')
  expect(onAutoComplete).toHaveBeenCalledWith(h)
})

it('has Pause and +5 for every timer, and Finish only for a stopwatch', () => {
  const onPause = vi.fn(), onAdd = vi.fn(), onFinish = vi.fn()
  const first = bar(habit({ id: 'h1', type: 'timer', minutes: 25 }), { onPause, onAdd, onFinish })
  fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
  fireEvent.click(screen.getByRole('button', { name: 'Add five minutes' }))
  expect(onPause).toHaveBeenCalled(); expect(onAdd).toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull()
  first.unmount(); cleanup()
  bar(habit({ id: 'h1', type: 'timer', minutes: 25, timerMode: 'stopwatch' }), { onFinish })
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
  expect(onFinish).toHaveBeenCalled()
})
