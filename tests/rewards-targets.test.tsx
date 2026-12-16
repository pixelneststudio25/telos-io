// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BadgeCeremony } from '../src/app/rewards/BadgeCeremony'
import { LevelUpPill } from '../src/app/rewards/LevelUpPill'

afterEach(cleanup)

/** jsdom has no layout, so read the size the classes ask for. Tailwind steps are 4 px each. */
const px = (cls: string, rx: RegExp) => { const m = cls.match(rx); return m ? Number(m[1]) * 4 : 0 }
const height = (cls: string) => Math.max(px(cls, /(?:^|\s)h-(\d+)(?:\s|$)/), px(cls, /(?:^|\s)size-(\d+)(?:\s|$)/), px(cls, /(?:^|\s)min-h-(\d+)(?:\s|$)/))

describe('touch targets are at least 48 px', () => {
  it('every button in the ceremony', () => {
    render(<BadgeCeremony open plan={{ show: ['streak-7'], silent: [], headline: 'streak-7', also: [] }} reward="full" haptics={false} sound={false} onClose={vi.fn()} onSeeAll={vi.fn()} />)
    const names = ['Nice', 'Share this', 'See all badges', 'Close']
    for (const n of names) expect(height(screen.getByRole('button', { name: n }).className), n).toBeGreaterThanOrEqual(48)
  })
  it('the level-up pill: padding plus line height', () => {
    render(<LevelUpPill from={1} to={2} haptics={false} sound={false} onDone={vi.fn()} />)
    const pill = screen.getByTestId('level-up')
    const pad = px(pill.className, /(?:^|\s)py-(\d+)(?:\s|$)/) * 2
    const line = px(pill.querySelector('.serif')!.className, /leading-(\d+)/)
    expect(pad + line).toBeGreaterThanOrEqual(48)
  })
})
