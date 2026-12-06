// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YouScreen } from '../src/app/you/YouScreen'
import { INSTALL_DISMISS_KEY, resetInstallForTests, startInstallCapture } from '../src/lib/install'
import { emptyData } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith } from './helpers'

afterEach(cleanup)
let n = 0
async function mount() {
  const db = new TelosDB(`install-row-${n++}`)
  const data = dataWith({ settings: { ...emptyData().settings } })
  await replaceAll(db, data)
  render(<YouScreen store={new Store(db, data)} />)
}
const offer = (prompt: () => Promise<void>) => act(() => {
  const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>
  e.prompt = prompt; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e)
})

describe('You: Install app row', () => {
  beforeEach(() => { localStorage.removeItem(INSTALL_DISMISS_KEY); resetInstallForTests() })

  it('is always on the hub, even after Not now', async () => {
    localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()))
    await mount()
    expect(screen.getByText('Install app', { selector: 'span' })).toBeTruthy()
    expect(screen.queryByTestId('install-card')).toBeNull()
  })

  it('installs in one tap once the browser has made its offer', async () => {
    startInstallCapture(window)
    await mount()
    const prompt = vi.fn(async () => {})
    offer(prompt)
    fireEvent.click(screen.getByText('Install app', { selector: 'span' }).closest('button')!)
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  it('opens plain how-to steps when the browser has no install offer', async () => {
    await mount()
    fireEvent.click(screen.getByText('Install app', { selector: 'span' }).closest('button')!)
    expect(await screen.findByTestId('install-manual')).toBeTruthy()
  })
})
