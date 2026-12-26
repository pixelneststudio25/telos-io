// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitForElementToBeRemoved } from '@testing-library/react'
import { LazyMotion, domAnimation } from 'motion/react'
import { describe, expect, it, vi } from 'vitest'
import { UpdateBanner } from '../src/app/AppShell'

const wrap = (el: React.ReactNode) => <LazyMotion features={domAnimation}>{el}</LazyMotion>

describe('UpdateBanner', () => {
  it('shows nothing until a new version is waiting', () => {
    render(wrap(<UpdateBanner onRefresh={null} />))
    expect(screen.queryByText('A fresh Telos is ready')).toBeNull()
  })
  it('offers Refresh and only acts when tapped', () => {
    const refresh = vi.fn()
    render(wrap(<UpdateBanner onRefresh={refresh} />))
    expect(screen.getByText('A fresh Telos is ready')).toBeTruthy()
    expect(refresh).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(refresh).toHaveBeenCalledTimes(1)
  })
  it('hides when Later is tapped', async () => {
    cleanup()
    render(wrap(<UpdateBanner onRefresh={() => {}} />))
    fireEvent.click(screen.getByRole('button', { name: 'Later' }))
    await waitForElementToBeRemoved(() => screen.queryByText('A fresh Telos is ready'))
  })
})
