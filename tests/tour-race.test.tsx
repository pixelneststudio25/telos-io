// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Tour } from '../src/app/tour/Tour'
import { completeTourStep, readTour, startTour } from '../src/lib/tour'

const RECT = { top: 300, left: 20, width: 200, height: 56, right: 220, bottom: 356, x: 20, y: 300, toJSON: () => ({}) }
afterEach(() => { cleanup(); document.body.innerHTML = ''; vi.restoreAllMocks() })

describe('tap the instant a mark is drawn', () => {
  it('counts', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => RECT as DOMRect)
    startTour(); for (const id of ['complete', 'add', 'theme', 'plan', 'select', 'challenges'] as const) completeTourStep(id)
    const btn = document.createElement('button'); btn.setAttribute('data-tour', 'reminders'); document.body.appendChild(btn)
    let tapped = false
    const mo = new MutationObserver(() => { if (!tapped && document.querySelector('[data-testid="tour-card"]')) { tapped = true; btn.click() } })
    mo.observe(document.body, { childList: true, subtree: true })
    render(<Tour screen="you" doneToday={0} adding={false} reward="balanced" settleMs={0} holdMs={0} />)
    await waitFor(() => expect(tapped).toBe(true))
    await waitFor(() => expect(readTour()?.active).toBe(false))
    mo.disconnect()
  })
})
