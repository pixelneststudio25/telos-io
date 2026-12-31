// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBusy } from '../src/components/Busy'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('useBusy', () => {
  it('does not update after the page is gone', async () => {
    vi.useFakeTimers()
    const { result, unmount } = renderHook(() => useBusy(500))
    let done!: Promise<void>
    await act(async () => { done = result.current[1](() => {}) })
    unmount()
    vi.stubGlobal('window', undefined)
    await vi.advanceTimersByTimeAsync(500)
    await expect(done).resolves.toBeUndefined()
  })
})
