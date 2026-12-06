// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { LazyMotion, domAnimation } from 'motion/react'
import { describe, expect, it, vi } from 'vitest'
import { UpdateBanner } from '../src/app/AppShell'

const wrap = (el: React.ReactNode) => <LazyMotion features={domAnimation}>{el}</LazyMotion>

describe('UpdateBanner', () => {
  it('shows nothing until a new version is waiting', () => {
    render(wrap(<UpdateBanner onRefresh={null} />))
    expect(screen.queryByText('New version ready')).toBeNull()
  })
  it('offers Refresh and only acts when tapped', () => {
    const refresh = vi.fn()
    render(wrap(<UpdateBanner onRefresh={refresh} />))
    expect(screen.getByText('New version ready')).toBeTruthy()
    expect(refresh).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
