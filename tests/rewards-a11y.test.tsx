// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/sound', async (orig) => ({ ...(await orig<typeof import('../src/lib/sound')>()), playSound: vi.fn(() => true) }))

import { BadgeCeremony } from '../src/app/rewards/BadgeCeremony'
import { LevelCard } from '../src/app/progress/LevelCard'
import type { CeremonyPlan } from '../src/domain/rewards'
import { dataWith, doneLogs, habit, span } from './helpers'

const plan: CeremonyPlan = { show: ['first-perfect-day'], silent: [], headline: 'first-perfect-day', also: [] }
beforeEach(() => { Object.defineProperty(navigator, 'vibrate', { value: vi.fn(), configurable: true, writable: true }) })
afterEach(() => { cleanup(); vi.useRealTimers() })

function Host({ open, onClose = () => {} }: { open: boolean; onClose?: () => void }) {
  return <><button type="button">opener</button><BadgeCeremony open={open} plan={plan} reward="balanced" haptics={false} sound={false} onClose={onClose} onSeeAll={() => {}} /></>
}

describe('the badge ceremony, for keyboard and screen reader', () => {
  it('is a modal dialog with a name, and focus moves inside it', () => {
    render(<Host open />)
    const d = screen.getByRole('dialog', { name: 'New badge' })
    expect(d.getAttribute('aria-modal')).toBe('true')
    expect(d.contains(document.activeElement)).toBe(true)
  })
  it('keeps Tab inside, both directions', () => {
    render(<Host open />)
    const d = screen.getByRole('dialog')
    const buttons = within(d).getAllByRole('button')
    buttons[buttons.length - 1].focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(buttons[0])
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(buttons[buttons.length - 1])
  })
  it('closes on Escape and hands focus back to what had it before', () => {
    const onClose = vi.fn()
    const { rerender } = render(<Host open={false} onClose={onClose} />)
    const opener = screen.getByRole('button', { name: 'opener' })
    opener.focus()
    rerender(<Host open onClose={onClose} />)
    expect(document.activeElement).not.toBe(opener)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
    rerender(<Host open={false} onClose={onClose} />)
    expect(document.activeElement).toBe(opener)
  })
  it('has a polite status region for the share note that is always in the page', () => {
    render(<Host open />)
    fireEvent.click(screen.getByRole('button', { name: 'Share this' }))
    const live = within(screen.getByRole('dialog', { name: 'Share this' })).getByRole('status')
    expect(live.getAttribute('aria-live')).toBe('polite')
  })
  it('hides the confetti from a screen reader', () => {
    render(<Host open />)
    expect(document.querySelectorAll('[data-testid="confetti-bit"]').length).toBeGreaterThan(0)
    for (const bit of document.querySelectorAll('[data-testid="confetti-bit"]')) expect(bit.closest('[aria-hidden="true"]')).toBeTruthy()
  })
})


describe('the level card, for a screen reader', () => {
  const data = () => {
    const base = dataWith({ habits: [habit({ id: 'a' })], logs: doneLogs('a', ...span('2026-11-01', '2026-11-15')) })
    return { ...base, settings: { ...base.settings, reward: 'balanced' as const } }
  }
  it('is a section named by its heading, with a labelled progress bar', () => {
    render(<LevelCard data={data()} />)
    const sec = screen.getByRole('region', { name: 'Level' })
    const bar = within(sec).getByRole('progressbar')
    expect(bar.getAttribute('aria-label')).toMatch(/to level 2/)
    expect(bar.getAttribute('aria-valuemin')).toBe('0')
    expect(bar.getAttribute('aria-valuemax')).toBe('100')
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
  })
})
