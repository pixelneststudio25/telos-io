// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Set before anything reads the preference: Motion reads it once.
window.matchMedia = ((q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia

import { BadgeCeremony } from '../src/app/rewards/BadgeCeremony'

afterEach(cleanup)

describe('the badge ceremony with reduced motion', () => {
  it('drops the burst', () => {
    render(<BadgeCeremony open plan={{ show: ['streak-7'], silent: [], headline: 'streak-7', also: [] }} reward="full" haptics={false} sound={false} onClose={vi.fn()} onSeeAll={vi.fn()} />)
    expect(document.querySelectorAll('[data-testid="confetti-bit"]')).toHaveLength(0)
    expect(document.querySelector('[data-testid="ceremony-title"]')?.textContent).toBe('7-day streak')
  })
})
