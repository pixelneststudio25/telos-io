// @vitest-environment jsdom
import { renderHook, act, cleanup, render, screen, fireEvent } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useLoadingPhase } from '../src/hooks/useLoadingPhase'
import { useScrollDirection, useScrolled } from '../src/hooks/useScroll'
import { TodaySkeleton } from '../src/components/Skeleton'
import { EmptyState } from '../src/components/EmptyState'

afterEach(() => { cleanup(); vi.useRealTimers() })

it('follows the loading timing rules', () => {
  vi.useFakeTimers()
  const { result, rerender } = renderHook(({ l }) => useLoadingPhase(l), { initialProps: { l: true } })
  expect(result.current).toBe('hidden')
  act(() => { vi.advanceTimersByTime(149) }); expect(result.current).toBe('hidden')
  act(() => { vi.advanceTimersByTime(1) }); expect(result.current).toBe('skeleton')
  act(() => { vi.advanceTimersByTime(850) }); expect(result.current).toBe('message')
  act(() => { vi.advanceTimersByTime(4000) }); expect(result.current).toBe('retry')
  rerender({ l: false }); expect(result.current).toBe('idle')
})

it('shows nothing at all when loading finishes inside 150 ms', () => {
  vi.useFakeTimers()
  const { result, rerender } = renderHook(({ l }) => useLoadingPhase(l), { initialProps: { l: true } })
  act(() => { vi.advanceTimersByTime(100) })
  rerender({ l: false })
  expect(result.current).toBe('idle')
  act(() => { vi.advanceTimersByTime(5000) })
  expect(result.current).toBe('idle')
})

const scrollTo = (y: number) => { Object.defineProperty(window, 'scrollY', { value: y, configurable: true }); window.dispatchEvent(new Event('scroll')) }

it('hides on scroll down and returns on scroll up, ignoring jitter', () => {
  scrollTo(0)
  const { result } = renderHook(() => useScrollDirection(80, 8))
  expect(result.current).toBe('up')
  act(() => scrollTo(4)); expect(result.current).toBe('up')
  act(() => scrollTo(200)); expect(result.current).toBe('down')
  act(() => scrollTo(150)); expect(result.current).toBe('up')
})

it('collapses the title past the threshold', () => {
  scrollTo(0)
  const { result } = renderHook(() => useScrolled(48))
  expect(result.current).toBe(false)
  act(() => scrollTo(60)); expect(result.current).toBe(true)
})

it('skeleton announces one Loading status and is busy', () => {
  render(<TodaySkeleton />)
  const s = screen.getByRole('status')
  expect(s.getAttribute('aria-busy')).toBe('true')
  expect(screen.getAllByText('Loading')).toHaveLength(1)
})

it('empty state has a headline, a line of body and one verb button', () => {
  const on = vi.fn()
  render(<EmptyState title="Start with one habit" body="Habits you add appear here." action="Create habit" onAction={on} />)
  expect(screen.getByRole('heading', { name: 'Start with one habit' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Create habit' }))
  expect(on).toHaveBeenCalled()
})
