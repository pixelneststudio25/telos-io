// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YouScreen } from '../src/app/you/YouScreen'
import { WHATS_NEW } from '../src/app/you/whatsNew'
import { APP_VERSION } from '../src/lib/version'
import { applyTheme } from '../src/lib/theme'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, season } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T09:00:00')) })

let n = 0
async function mount(patch: Parameters<typeof dataWith>[0] = {}, onOpenSeasons?: () => void) {
  const db = new TelosDB(`you-p71-${n++}`)
  const data = dataWith(patch)
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<YouScreen store={store} onOpenSeasons={onOpenSeasons} />)
  return store
}
const open = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const settings = (s: Store) => s.getSnapshot().data.settings

describe('Experience pages', () => {
  it('Appearance previews each theme and applies the choice at once', async () => {
    const store = await mount()
    open(/^Appearance/)
    expect(screen.getByRole('radiogroup', { name: 'Appearance' })).toBeTruthy()
    for (const t of ['device', 'light', 'dark']) expect(screen.getByTestId(`theme-preview-${t}`)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Dark/ }))
    await waitFor(() => expect(settings(store).theme).toBe('dark'))
    expect(screen.getByRole('radio', { name: /Dark/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('Reward style shows a demo for each choice and saves it', async () => {
    const store = await mount()
    open(/^Reward style/)
    for (const r of ['quiet', 'balanced', 'full']) expect(screen.getByTestId(`reward-demo-${r}`)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Quiet/ }))
    await waitFor(() => expect(settings(store).reward).toBe('quiet'))
    fireEvent.click(screen.getByRole('radio', { name: /Full/ }))
    await waitFor(() => expect(settings(store).reward).toBe('full'))
  })

  it('Week starts on reorders the preview and saves', async () => {
    const store = await mount()
    open(/^Week starts on/)
    const first = () => within(screen.getByTestId('week-strip')).getAllByRole('listitem')[0].textContent
    expect(first()).toBe('M')
    fireEvent.click(screen.getByRole('radio', { name: 'Sunday' }))
    await waitFor(() => expect(settings(store).weekStart).toBe(0))
    expect(first()).toBe('S')
  })

  it('Haptics: saves, says so when off, and vibrates on a test when on', async () => {
    const vibrate = vi.fn(() => true)
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    const store = await mount()
    open(/^Haptics/)
    fireEvent.click(screen.getByRole('button', { name: 'Test a tick' }))
    expect(vibrate).toHaveBeenCalledWith(8)
    fireEvent.click(screen.getByRole('radio', { name: 'Off' }))
    await waitFor(() => expect(settings(store).haptics).toBe(false))
    vibrate.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Test a tick' }))
    expect(vibrate).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toMatch(/off/i)
  })

  it('Haptics: says plainly when the device cannot vibrate', async () => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true })
    await mount()
    open(/^Haptics/)
    fireEvent.click(screen.getByRole('button', { name: 'Test a tick' }))
    expect(screen.getByRole('status').textContent).toMatch(/can’t vibrate/)
  })

  it('Add button side moves the phone preview and saves', async () => {
    const store = await mount()
    open(/^Add button side/)
    expect(screen.getByTestId('phone').getAttribute('data-side')).toBe('right')
    fireEvent.click(screen.getByRole('radio', { name: 'Left' }))
    await waitFor(() => expect(settings(store).addSide).toBe('left'))
    expect(screen.getByTestId('phone').getAttribute('data-side')).toBe('left')
  })
})

describe('Pause page', () => {
  it('starts a pause today with no end date, then resuming removes it', async () => {
    const store = await mount()
    open(/^Pause/)
    fireEvent.click(screen.getByRole('button', { name: 'Start pause' }))
    await waitFor(() => expect(settings(store).pause).toEqual({ from: '2026-12-05' }))
    expect(screen.getByTestId('pause-status').textContent).toMatch(/Pause is on/)
    fireEvent.click(screen.getByRole('button', { name: 'Resume now' }))
    await waitFor(() => expect(settings(store).pause).toBeUndefined())
  })

  it('resuming a pause that has run keeps the days it covered', async () => {
    const store = await mount({ settings: { ...dataWith().settings, pause: { from: '2026-12-01' } } })
    open(/^Pause/)
    expect(screen.getByTestId('pause-status').textContent).toMatch(/5 days held/)
    fireEvent.click(screen.getByRole('button', { name: 'Resume now' }))
    await waitFor(() => expect(settings(store).pause).toEqual({ from: '2026-12-01', to: '2026-12-04' }))
  })

  it('a scheduled pause can be cancelled', async () => {
    const store = await mount({ settings: { ...dataWith().settings, pause: { from: '2026-12-10' } } })
    open(/^Pause/)
    expect(screen.getByTestId('pause-status').textContent).toMatch(/scheduled/i)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel scheduled pause' }))
    await waitFor(() => expect(settings(store).pause).toBeUndefined())
  })

  it('starting over an earlier pause asks first, and Cancel changes nothing', async () => {
    const earlier = { from: '2026-11-01', to: '2026-11-07' }
    const store = await mount({ settings: { ...dataWith().settings, pause: earlier } })
    open(/^Pause/)
    expect(screen.getByTestId('pause-last').textContent).toMatch(/Last pause/)
    fireEvent.click(screen.getByRole('button', { name: 'Start pause' }))
    expect(screen.getByText('Replace your last pause?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(settings(store).pause).toEqual(earlier)
    fireEvent.click(screen.getByRole('button', { name: 'Start pause' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start new pause' }))
    await waitFor(() => expect(settings(store).pause).toEqual({ from: '2026-12-05' }))
  })

  it('states what Pause does, including Seasons and challenges', async () => {
    await mount()
    open(/^Pause/)
    const text = document.body.textContent ?? ''
    expect(text).toMatch(/habit tracking only/)
    expect(text).toMatch(/Season dates do not move/)
    expect(text).toMatch(/challenge freezes/)
  })
})

describe('Seasons and About', () => {
  it('Seasons lists them and opens the Habits screen through the callback', async () => {
    const go = vi.fn()
    await mount({ seasons: [season({ name: 'Autumn reset' })] }, go)
    open(/^Seasons/)
    expect(screen.getByText('Autumn reset')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open Seasons' }))
    expect(go).toHaveBeenCalledOnce()
  })

  it('with no Seasons the button offers to create one', async () => {
    await mount()
    open(/^Seasons/)
    expect(screen.getByRole('button', { name: 'Create a Season' })).toBeTruthy()
  })

  it('How Telos works and What’s new render, and the hub shows the version', async () => {
    await mount()
    expect(screen.getByText('Version').closest('[class*="min-h-16"]')?.textContent).toContain(APP_VERSION)
    open(/^How Telos works/)
    expect(screen.getByText('The goal line')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    open(/^What’s new/)
    expect(screen.getByText(WHATS_NEW[0].title)).toBeTruthy()
  })

  it('the version is a real semver string from package.json', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+/)
  })
})

describe('theme application', () => {
  it('sets and clears data-theme, and fades only on a later change', () => {
    vi.useRealTimers()
    vi.useFakeTimers()
    const root = document.createElement('html')
    applyTheme('dark', root)
    expect(root.dataset.theme).toBe('dark')
    applyTheme('device', root)
    expect(root.dataset.theme).toBeUndefined()
    expect('fading' in root.dataset).toBe(true)
    vi.advanceTimersByTime(400)
    expect('fading' in root.dataset).toBe(false)
  })
})
