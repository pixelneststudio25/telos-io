// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InstallCard } from '../src/app/you/InstallCard'
import { INSTALL_DISMISS_KEY, resetInstallForTests, startInstallCapture } from '../src/lib/install'

describe('InstallCard', () => {
  beforeEach(() => { localStorage.removeItem(INSTALL_DISMISS_KEY); resetInstallForTests() })

  it('is absent when there is nothing to install', () => {
    render(<InstallCard />)
    expect(screen.queryByTestId('install-card')).toBeNull()
  })

  it('offers Install once the browser makes its offer, and stays hidden after Not now', () => {
    startInstallCapture(window)
    render(<InstallCard />)
    const prompt = vi.fn(async () => {})
    act(() => { const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>; e.prompt = prompt; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e) })
    expect(screen.getByTestId('install-card')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  it('Not now hides it and remembers', () => {
    startInstallCapture(window)
    render(<InstallCard />)
    act(() => { const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>; e.prompt = async () => {}; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); window.dispatchEvent(e) })
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.queryByTestId('install-card')).toBeNull()
    expect(localStorage.getItem(INSTALL_DISMISS_KEY)).not.toBeNull()
  })
})
