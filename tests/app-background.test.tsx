// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppBackground } from '../src/components/AppBackground'
import { BACKGROUNDS_KEY, reloadBackgroundPref, setBackgrounds } from '../src/lib/backgroundPref'
import type { BackgroundContext } from '../src/lib/backgrounds'
import { storageSpyTarget } from './helpers'

const today: BackgroundContext = { tab: 'today', hour: 12 }
const layers = (c: HTMLElement) => Array.from(c.querySelectorAll('.bg-layer')) as HTMLElement[]
const on = (c: HTMLElement) => layers(c).map((l) => l.classList.contains('is-on'))

describe('AppBackground', () => {
  beforeEach(() => { localStorage.removeItem(BACKGROUNDS_KEY); reloadBackgroundPref() })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('paints the first layer straight away', () => {
    const { container } = render(<AppBackground ctx={today} />)
    expect(on(container)).toEqual([true, false])
    expect(container.querySelector('.bg')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('does nothing when the background string has not changed', () => {
    const { container, rerender } = render(<AppBackground ctx={today} />)
    rerender(<AppBackground ctx={{ ...today, hour: 14 }} />) // still "day"
    expect(on(container)).toEqual([true, false])
  })

  it('crossfades by writing to the hidden layer, back and forth', () => {
    const { container, rerender } = render(<AppBackground ctx={today} />)
    rerender(<AppBackground ctx={{ tab: 'progress', hour: 12 }} />)
    expect(on(container)).toEqual([false, true])
    rerender(<AppBackground ctx={{ tab: 'you', hour: 12 }} />)
    expect(on(container)).toEqual([true, false])
    rerender(<AppBackground ctx={{ tab: 'habits', hour: 12 }} />)
    expect(on(container)).toEqual([false, true])
  })

  it('shows exactly one layer after quick switches', () => {
    const { container, rerender } = render(<AppBackground ctx={today} />)
    for (const tab of ['habits', 'progress', 'you', 'today', 'habits'] as const) rerender(<AppBackground ctx={{ tab, hour: 12 }} />)
    expect(on(container).filter(Boolean)).toHaveLength(1)
  })

  it('switches off and on again with a fresh write', () => {
    const { container } = render(<AppBackground ctx={today} />)
    act(() => setBackgrounds(false))
    expect(on(container)).toEqual([false, false])
    act(() => setBackgrounds(true))
    expect(on(container).filter(Boolean)).toHaveLength(1)
  })
})

describe('Backgrounds setting', () => {
  beforeEach(() => { localStorage.removeItem(BACKGROUNDS_KEY); reloadBackgroundPref() })
  afterEach(() => vi.restoreAllMocks())

  it('is on by default, sets data-bg, and survives a reload', () => {
    expect(document.documentElement.dataset.bg).toBe('on')
    setBackgrounds(false)
    expect(document.documentElement.dataset.bg).toBe('off')
    expect(localStorage.getItem(BACKGROUNDS_KEY)).toBe('off')
    reloadBackgroundPref()
    expect(document.documentElement.dataset.bg).toBe('off')
    setBackgrounds(true)
    reloadBackgroundPref()
    expect(document.documentElement.dataset.bg).toBe('on')
  })

  it('does not crash when storage fails', () => {
    vi.spyOn(storageSpyTarget(), 'setItem').mockImplementation(() => { throw new Error('full') })
    expect(() => setBackgrounds(false)).not.toThrow()
    expect(document.documentElement.dataset.bg).toBe('off')
  })
})
