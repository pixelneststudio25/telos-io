// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INSTALL_CONFIRM_MS, InstallPrompt } from '../src/app/InstallPrompt'
import { ToastProvider } from '../src/components/Toast'
import { TodayScreen } from '../src/app/today/TodayScreen'
import { toKey } from '../src/domain/dates'
import { INSTALL_DISMISS_KEY, resetInstallForTests, startInstallCapture } from '../src/lib/install'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, habit } from './helpers'

afterEach(() => cleanup())

describe('Today tells the shell when a completion happens', () => {
  let n = 0
  const DELAY = 40
  async function mount(alreadyDone = false) {
    const today = toKey(new Date())
    const h = habit({ createdAt: '2020-01-01' })
    const data = dataWith({ habits: [h], logs: alreadyDone ? [{ habitId: h.id, date: today, done: true }] : [] })
    const db = new TelosDB(`install-prompt-${n++}`)
    await replaceAll(db, data)
    const store = new Store(db, data)
    const onCompletion = vi.fn()
    render(<ToastProvider><TodayScreen store={store} goTo={() => {}} onCreate={() => {}} onEdit={() => {}} onCompletion={onCompletion} completionDelayMs={DELAY} /></ToastProvider>)
    return { store, h, today, onCompletion }
  }
  const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })

  it('fires once, after a short pause, when a habit is completed', async () => {
    const { store, h, today, onCompletion } = await mount()
    act(() => { store.toggleDone(h, today) })
    expect(onCompletion).not.toHaveBeenCalled()
    await waitFor(() => expect(onCompletion).toHaveBeenCalledTimes(1))
    await wait(DELAY * 2)
    expect(onCompletion).toHaveBeenCalledTimes(1)
  })

  it('does not fire when the completion is undone during the pause', async () => {
    const { store, h, today, onCompletion } = await mount()
    act(() => { store.toggleDone(h, today) })
    act(() => { store.toggleDone(h, today) })
    await wait(DELAY * 3)
    expect(onCompletion).not.toHaveBeenCalled()
  })

  it('does not fire for habits that were already done when the app opened', async () => {
    const { onCompletion } = await mount(true)
    await wait(DELAY * 3)
    expect(onCompletion).not.toHaveBeenCalled()
  })
})

describe('InstallPrompt', () => {
  let stop = () => {}
  beforeEach(() => { localStorage.removeItem(INSTALL_DISMISS_KEY); resetInstallForTests(); stop = startInstallCapture(window) })
  afterEach(() => { stop(); vi.useRealTimers() })

  /** The browser's install offer, with the person's answer under the test's control. */
  function offer() {
    let resolve: (v: { outcome: 'accepted' | 'dismissed' }) => void = () => {}
    const choice = new Promise<{ outcome: 'accepted' | 'dismissed' }>((r) => { resolve = r })
    const prompt = vi.fn(async () => {})
    act(() => { const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>; e.prompt = prompt; e.userChoice = choice; window.dispatchEvent(e) })
    return { prompt, choose: (o: 'accepted' | 'dismissed') => act(async () => { resolve({ outcome: o }); await Promise.resolve() }) }
  }
  const stage = () => screen.getByTestId('install-prompt').getAttribute('data-stage')
  const installed = () => act(() => { window.dispatchEvent(new Event('appinstalled')) })

  it('stays out of the way when closed', () => {
    render(<InstallPrompt open={false} onClose={() => {}} />)
    expect(screen.queryByTestId('install-prompt')).toBeNull()
  })

  it('Not now closes it and starts the 30-day pause', () => {
    const onClose = vi.fn()
    render(<InstallPrompt open onClose={onClose} />)
    expect(stage()).toBe('ask')
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(onClose).toHaveBeenCalled()
    expect(localStorage.getItem(INSTALL_DISMISS_KEY)).not.toBeNull()
  })

  it('shows a loader while the browser’s own dialog is open', () => {
    const o = offer()
    render(<InstallPrompt open onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    expect(o.prompt).toHaveBeenCalledTimes(1)
    expect(stage()).toBe('waiting')
    expect(screen.getByTestId('install-loading')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Install' })).toBeNull()
    expect(screen.getByText('Confirm to continue')).toBeTruthy()
  })

  it('keeps loading after Accept, then celebrates when the browser reports the install', async () => {
    const o = offer()
    const onClose = vi.fn()
    render(<InstallPrompt open onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    await o.choose('accepted')
    expect(stage()).toBe('installing')
    expect(screen.getByText('Adding Telos to your phone')).toBeTruthy()
    installed()
    expect(stage()).toBe('done')
    expect(screen.getByText('Find Telos on your home screen')).toBeTruthy()
    expect(screen.queryByTestId('install-loading')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onClose).toHaveBeenCalled()
    expect(localStorage.getItem(INSTALL_DISMISS_KEY)).toBeNull()
  })

  it('goes straight to success when the install report arrives before the answer', async () => {
    const o = offer()
    render(<InstallPrompt open onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    installed()
    expect(stage()).toBe('done')
    await o.choose('accepted')
    expect(stage()).toBe('done')
  })

  it('declining in the browser dialog closes the offer and starts the 30-day pause', async () => {
    const o = offer()
    const onClose = vi.fn()
    render(<InstallPrompt open onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    await o.choose('dismissed')
    expect(onClose).toHaveBeenCalled()
    expect(localStorage.getItem(INSTALL_DISMISS_KEY)).not.toBeNull()
  })

  it('says plainly when no report arrives, instead of claiming success', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const o = offer()
    render(<InstallPrompt open onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    await o.choose('accepted')
    expect(stage()).toBe('installing')
    await act(async () => { vi.advanceTimersByTime(INSTALL_CONFIRM_MS + 10) })
    expect(stage()).toBe('pending')
    expect(screen.getByText('Telos is on its way')).toBeTruthy()
  })

  it('points to the browser menu when the offer was already used', async () => {
    render(<InstallPrompt open onClose={() => {}} />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Install' })) })
    expect(stage()).toBe('unavailable')
    expect(screen.getByText('Install from your browser menu')).toBeTruthy()
  })

  it('closing while it installs is not a refusal', async () => {
    const o = offer()
    const onClose = vi.fn()
    render(<InstallPrompt open onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    await o.choose('accepted')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
    expect(localStorage.getItem(INSTALL_DISMISS_KEY)).toBeNull()
  })

  it('sweeps the success line, except in Quiet reward style', async () => {
    const sweeps = async (reward: 'balanced' | 'quiet') => {
      cleanup(); resetInstallForTests()
      const o = offer()
      render(<InstallPrompt open onClose={() => {}} reward={reward} />)
      fireEvent.click(screen.getByRole('button', { name: 'Install' }))
      await o.choose('accepted'); installed()
      return screen.getByRole('progressbar', { name: 'Telos installed' }).querySelectorAll('[aria-hidden="true"]').length
    }
    expect(await sweeps('balanced')).toBe(1)
    expect(await sweeps('quiet')).toBe(0)
  })
})
