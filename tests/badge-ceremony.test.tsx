// @vitest-environment jsdom
import { useState } from 'react'
import { Moment } from '../src/components/Moment'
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
    show(one, { reward: 'full' })
    expect(playSound).toHaveBeenCalledWith(true, 'milestone')
    expect(navigator.vibrate).toHaveBeenCalled()
    cleanup(); vi.clearAllMocks()
    show(one, { haptics: false, sound: false })
    expect(playSound).toHaveBeenCalledWith(false, 'milestone')
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })
  // jsdom has no object URLs.
  beforeEach(() => { URL.createObjectURL = vi.fn(() => 'blob:card'); URL.revokeObjectURL = vi.fn() })
  const preview = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Share this' }))
    return await screen.findByRole('button', { name: 'Share' })
  }
  it('previews the headline badge, then shares it', async () => {
    const blob = new Blob(['x'], { type: 'image/png' })
    vi.mocked(renderCardBlob).mockResolvedValue(blob)
    vi.mocked(shareImage).mockResolvedValue('shared')
    show(several)
    const share = await preview()
    await vi.waitFor(() => expect((share as HTMLButtonElement).disabled).toBe(false))
    expect(shareImage).not.toHaveBeenCalled()
    fireEvent.click(share)
    await vi.waitFor(() => expect(shareImage).toHaveBeenCalledWith(blob, 'telos-streak-7.png', '7-day streak on Telos'))
  })
  it('redraws for the square size and names the file to match', async () => {
    vi.mocked(renderCardBlob).mockResolvedValue(new Blob(['x']))
    vi.mocked(shareImage).mockResolvedValue('saved')
    show(several)
    const share = await preview()
    fireEvent.click(screen.getByRole('button', { name: 'Square' }))
    await vi.waitFor(() => expect(vi.mocked(renderCardBlob).mock.lastCall?.[2]).toBe('square'))
    await vi.waitFor(() => expect((share as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(share)
    await vi.waitFor(() => expect(vi.mocked(shareImage).mock.lastCall?.[1]).toBe('telos-streak-7-square.png'))
    expect(await screen.findByText('Saved to your downloads.')).toBeTruthy()
  })
  it('offers the name only when there is one, switched off', async () => {
    vi.mocked(renderCardBlob).mockResolvedValue(null)
    show(one, { userName: 'Sam' })
    await preview()
    expect((screen.getByRole('checkbox', { name: 'Show my name' }) as HTMLInputElement).checked).toBe(false)
    expect(await screen.findByText('Couldn’t make the card here.')).toBeTruthy()
  })
  it('renders nothing when there is no badge to show', () => {
    show({ show: [], silent: [], headline: null, also: [] })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('one celebration at a time', () => {
  const moment = (headline: string, onClose: () => void) => <Moment testId="m" kind="level" level="full" particles={0} sound={false} words={{ headline, sub: '' }} onClose={onClose} />
  function Two() {
    const [first, setFirst] = useState(true)
    return <>{first && moment('One', () => setFirst(false))}{moment('Two', () => {})}</>
  }
  it('holds the second back until the first is closed, and neither closes by itself', async () => {
    render(<Two />)
    expect(screen.getAllByTestId('m')).toHaveLength(1)
    expect(screen.getByRole('dialog', { name: 'Celebration: One' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('dialog', { name: 'Celebration: Two' })).toBeTruthy()
    cleanup()
  })
})
