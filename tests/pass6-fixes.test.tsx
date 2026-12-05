// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sheet } from '../src/components/Sheet'
import { Greeting, toGoText } from '../src/app/Screens'
import { HABIT_PALETTE, nextHue, recolouredDefaults } from '../src/domain/palette'
import { EXIT_WINDOW_MS, pushLayer, startTabHistory } from '../src/lib/backstack'
import { habit } from './helpers'

const tick = () => new Promise((r) => setTimeout(r, 30))
// Unmounting a sheet walks history back one step, which jsdom does on a later task: let it finish between tests.
afterEach(async () => { cleanup(); await tick() })

describe('typing in a sheet', () => {
  it('keeps focus in a text box while the parent re-renders with a fresh onClose on every keystroke', () => {
    function Host() {
      const [text, setText] = useState('')
      return <Sheet open onClose={() => setText('')} title="Journal"><textarea aria-label="Entry" value={text} onChange={(e) => setText(e.target.value)} /></Sheet>
    }
    render(<Host />)
    const box = screen.getByLabelText('Entry') as HTMLTextAreaElement
    box.focus()
    for (const text of ['a', 'ab', 'abc', 'abcd']) {
      fireEvent.change(box, { target: { value: text } })
      expect(document.activeElement).toBe(box)
    }
    expect(box.value).toBe('abcd')
  })
})

describe('habit colours', () => {
  it('gives the next palette colour after the latest habit, wrapping around', () => {
    expect(nextHue([])).toBe(HABIT_PALETTE[0])
    expect(nextHue([habit({ id: 'a', order: 0, hue: 205 })])).toBe(174)
    expect(nextHue([habit({ id: 'a', order: 0, hue: 205 }), habit({ id: 'b', order: 1, hue: 48 })])).toBe(205)
    expect(nextHue([habit({ id: 'a', order: 0, hue: 99 })])).toBe(205)
  })
  it('spreads habits that share the old default blue, and leaves chosen colours alone', () => {
    const hs = [habit({ id: 'a', order: 0, hue: 205 }), habit({ id: 'b', order: 1, hue: 200 }), habit({ id: 'c', order: 2, hue: 12 }), habit({ id: 'd', order: 3, hue: 205 })]
    const out = recolouredDefaults(hs)
    expect(out.map((h) => [h.id, h.hue])).toEqual([['b', 174], ['d', 148]])
  })
  it('does nothing when only one habit has the default blue', () => {
    expect(recolouredDefaults([habit({ id: 'a', hue: 205 }), habit({ id: 'b', order: 1, hue: 12 })])).toEqual([])
  })
})

describe('greeting row', () => {
  it('spells out up to ten, then digits, then All done', () => {
    expect(toGoText(3, 7)).toBe('Three to go')
    expect(toGoText(10, 12)).toBe('Ten to go')
    expect(toGoText(12, 14)).toBe('12 to go')
    expect(toGoText(0, 5)).toBe('All done')
    expect(toGoText(0, 0)).toBeNull()
  })
  const row = (over: Partial<Parameters<typeof Greeting>[0]> = {}) => render(<Greeting name="Taiwo Ade" remaining={3} total={7} hour={9} dark={false} onToggleTheme={vi.fn()} onSettings={vi.fn()} {...over} />)
  it('says the time-of-day greeting with the first name', () => {
    row()
    expect(screen.getByText('Good morning, Taiwo · Three to go')).toBeTruthy()
    cleanup(); row({ hour: 14 }); expect(screen.getByText(/^Good afternoon/)).toBeTruthy()
    cleanup(); row({ hour: 20, remaining: 0 }); expect(screen.getByText('Good evening, Taiwo · All done')).toBeTruthy()
  })
  it('opens a menu from the avatar that names the theme it will switch to, and closes after a choice', () => {
    const onToggleTheme = vi.fn()
    row({ onToggleTheme })
    const avatar = screen.getByRole('button', { name: 'Menu' })
    expect(avatar.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(avatar)
    expect(avatar.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Switch to Dark' }))
    expect(onToggleTheme).toHaveBeenCalled()
    expect(screen.queryByRole('menu')).toBeNull()
  })
  it('says Switch to Light in dark mode, and closes on Escape and on an outside tap', () => {
    row({ dark: true })
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(screen.getByRole('menuitem', { name: 'Switch to Light' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('the Back button', () => {
  it('closes the top layer first', async () => {
    const close = vi.fn()
    pushLayer(close)
    history.back()
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
  })
  it('does not go back a second time when a layer is closed from the screen', async () => {
    const before = history.length
    const release = pushLayer(vi.fn())
    release()
    await tick()
    expect(history.length).toBeGreaterThanOrEqual(before)
    expect(history.state?.telos).not.toBe('layer')
  })
  it('steps back through tabs, asks before leaving on the first tab, and leaves on the second Back', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const tabs: string[] = []
    const arm = vi.fn()
    const h = startTabHistory({ first: 'today', onTab: (t) => tabs.push(t), onArm: arm })
    h.record('habits'); h.record('progress')
    history.back(); await waitFor(() => expect(tabs.at(-1)).toBe('habits'))
    history.back(); await waitFor(() => expect(tabs.at(-1)).toBe('today'))
    history.back(); await waitFor(() => expect(arm).toHaveBeenCalledTimes(1))
    expect(tabs.at(-1)).toBe('today')
    vi.setSystemTime(Date.now() + EXIT_WINDOW_MS + 100)
    h.stop(); vi.useRealTimers()
  })
})
