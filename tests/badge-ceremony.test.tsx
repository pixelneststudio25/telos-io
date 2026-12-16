// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/shareCard', async (orig) => ({ ...(await orig<typeof import('../src/lib/shareCard')>()), renderCardBlob: vi.fn(), shareImage: vi.fn() }))
vi.mock('../src/lib/sound', async (orig) => ({ ...(await orig<typeof import('../src/lib/sound')>()), playSound: vi.fn(() => true) }))

import { BadgeCeremony } from '../src/app/rewards/BadgeCeremony'
import type { CeremonyPlan } from '../src/domain/rewards'
import { renderCardBlob, shareImage } from '../src/lib/shareCard'
import { playSound } from '../src/lib/sound'

const one: CeremonyPlan = { show: ['first-perfect-day'], silent: [], headline: 'first-perfect-day', also: [] }
const several: CeremonyPlan = { show: ['first-perfect-day', 'first-perfect-week', 'streak-7'], silent: [], headline: 'streak-7', also: ['first-perfect-day', 'first-perfect-week'] }

const show = (plan = one, p: Partial<Parameters<typeof BadgeCeremony>[0]> = {}) => {
  const onClose = vi.fn(); const onSeeAll = vi.fn()
  render(<BadgeCeremony open plan={plan} reward="balanced" haptics sound onClose={onClose} onSeeAll={onSeeAll} {...p} />)
  return { onClose, onSeeAll }
}
beforeEach(() => { vi.clearAllMocks(); Object.defineProperty(navigator, 'vibrate', { value: vi.fn(), configurable: true, writable: true }) })
afterEach(cleanup)

describe('the badge ceremony', () => {
  it('says what was earned and what it means', () => {
    show()
    const dialog = screen.getByRole('dialog', { name: 'New badge' })
    expect(within(dialog).getByTestId('ceremony-title').textContent).toBe('First perfect day')
    expect(within(dialog).getByText('Every habit done in one day.')).toBeTruthy()
    expect(within(dialog).queryByTestId('ceremony-also')).toBeNull()
  })
  it('leads with the latest badge and lists the others under it', () => {
    show(several)
    expect(screen.getByTestId('ceremony-title').textContent).toBe('7-day streak')
    const also = screen.getByTestId('ceremony-also')
    expect(within(also).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['First perfect week', 'First perfect day'])
  })
  it('has Nice, Share this and See all badges, each a real button', () => {
    const { onClose, onSeeAll } = show()
    fireEvent.click(screen.getByRole('button', { name: 'Nice' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'See all badges' }))
    expect(onSeeAll).toHaveBeenCalledTimes(1)
  })
  it('closes with Escape and stays open on its own (no timer)', () => {
    vi.useFakeTimers()
    const { onClose } = show()
    vi.advanceTimersByTime(60_000)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
  it('bursts 8 bits on Balanced and 12 on Full', () => {
    show()
    expect(document.querySelectorAll('[data-testid="confetti-bit"]')).toHaveLength(8)
    cleanup()
    show(one, { reward: 'full' })
    expect(document.querySelectorAll('[data-testid="confetti-bit"]')).toHaveLength(12)
  })
  it('plays the sound and the buzz only when those settings are on', () => {
    show()
    expect(playSound).toHaveBeenCalledWith(true, 'milestone')
    expect(navigator.vibrate).toHaveBeenCalled()
    cleanup(); vi.clearAllMocks()
    show(one, { haptics: false, sound: false })
    expect(playSound).toHaveBeenCalledWith(false, 'milestone')
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })
  it('shares a card for the headline badge', async () => {
    const blob = new Blob(['x'], { type: 'image/png' })
    vi.mocked(renderCardBlob).mockResolvedValue(blob)
    vi.mocked(shareImage).mockResolvedValue('shared')
    show(several)
    fireEvent.click(screen.getByRole('button', { name: 'Share this' }))
    await vi.waitFor(() => expect(shareImage).toHaveBeenCalledWith(blob, 'telos-streak-7.png', '7-day streak on Telos'))
  })
  it('says so when the card cannot be made, and when it was saved instead', async () => {
    vi.mocked(renderCardBlob).mockResolvedValueOnce(null)
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Share this' }))
    expect(await screen.findByText('Couldn’t make the card here.')).toBeTruthy()
    vi.mocked(renderCardBlob).mockResolvedValueOnce(new Blob(['x']))
    vi.mocked(shareImage).mockResolvedValueOnce('saved')
    fireEvent.click(screen.getByRole('button', { name: 'Share this' }))
    expect(await screen.findByText('Saved to your downloads.')).toBeTruthy()
  })
  it('renders nothing when there is no badge to show', () => {
    show({ show: [], silent: [], headline: null, also: [] })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
