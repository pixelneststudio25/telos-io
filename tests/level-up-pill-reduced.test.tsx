// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Set before anything reads the preference: Motion reads it once.
window.matchMedia = ((q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia

import { LevelUpPill } from '../src/app/rewards/LevelUpPill'

afterEach(cleanup)

describe('the level-up pill with reduced motion', () => {
  it('shows the new level straight away, with no roll', () => {
    render(<LevelUpPill from={2} to={3} haptics={false} sound={false} onDone={vi.fn()} />)
    expect(document.querySelector('[data-testid="level-up"] [aria-hidden="true"] .sr-only')?.textContent).toBe('3')
  })
})
