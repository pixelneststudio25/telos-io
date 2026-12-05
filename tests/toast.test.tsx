// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TOAST_MS, TOAST_UNDO_MS, ToastProvider, useToast } from '../src/components/Toast'

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => { cleanup(); vi.useRealTimers() })

function Trigger({ undo }: { undo?: () => void }) {
  const toast = useToast()
  return <button onClick={() => toast({ message: 'Habit added', action: undo ? { label: 'Undo', onClick: undo } : undefined })}>go</button>
}

it('appears, then auto-dismisses after 3 seconds', async () => {
  render(<ToastProvider><Trigger /></ToastProvider>)
  fireEvent.click(screen.getByText('go'))
  expect(screen.getByText('Habit added')).toBeTruthy()
  act(() => { vi.advanceTimersByTime(TOAST_MS - 100) })
  expect(screen.queryByText('Habit added')).not.toBeNull()
  act(() => { vi.advanceTimersByTime(200) })
  await waitFor(() => expect(screen.queryByText('Habit added')).toBeNull())
})

it('runs Undo and dismisses', async () => {
  const undo = vi.fn()
  render(<ToastProvider><Trigger undo={undo} /></ToastProvider>)
  fireEvent.click(screen.getByText('go'))
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(undo).toHaveBeenCalledTimes(1)
  await waitFor(() => expect(screen.queryByText('Habit added')).toBeNull())
})

it('announces politely', () => {
  render(<ToastProvider><Trigger /></ToastProvider>)
  expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite')
})

it('stays 4.5 seconds when it carries Undo', async () => {
  render(<ToastProvider><Trigger undo={() => {}} /></ToastProvider>)
  fireEvent.click(screen.getByText('go'))
  act(() => { vi.advanceTimersByTime(TOAST_MS + 500) })
  expect(screen.queryByText('Habit added')).not.toBeNull()
  act(() => { vi.advanceTimersByTime(TOAST_UNDO_MS - TOAST_MS) })
  await waitFor(() => expect(screen.queryByText('Habit added')).toBeNull())
})
