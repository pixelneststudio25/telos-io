// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GoogleButton } from '../src/app/onboarding/visuals'
import { OnboardingFlow } from '../src/app/onboarding/OnboardingFlow'
import { ToastProvider } from '../src/components/Toast'
import { TelosDB } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith } from './helpers'

vi.mock('../src/lib/account', async (original) => ({ ...(await original<typeof import('../src/lib/account')>()), signInConfigured: () => true }))
vi.mock('../src/lib/googleRedirect', () => ({ startGoogle: () => new Promise(() => {}), finishGoogle: async () => null }))
afterEach(() => { cleanup(); sessionStorage.clear() })

describe('Google button', () => {
  it('spins with the same label while busy, and clears when the page is shown again', () => {
    render(<GoogleButton onProblem={() => {}} />)
    const button = screen.getByRole('button', { name: 'Continue with Google' }) as HTMLButtonElement
    fireEvent.click(button)
    expect(button.disabled).toBe(true)
    expect(screen.getByTestId('google-spinner')).toBeTruthy()
    expect(button.textContent).toBe('Continue with Google')
    fireEvent(window, new Event('pageshow'))
    expect(button.disabled).toBe(false)
    expect(screen.queryByTestId('google-spinner')).toBeNull()
  })
})

describe('Starter tabs', () => {
  it('count the picks in each area', async () => {
    const store = new Store(new TelosDB('f8-tabs'), dataWith())
    render(<ToastProvider><OnboardingFlow store={store} mode="first" /></ToastProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    fireEvent.click(await screen.findByRole('button', { name: 'No' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Body/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /^Mind/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.queryByTestId('tab-count')).toBeNull()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Drink a glass of water' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Walk for 20 minutes' }))
    expect(screen.getByTestId('tab-count').textContent).toBe('2')
    expect(screen.getByRole('tab', { name: 'Body' }).getAttribute('aria-description')).toBe('2 chosen')
  })
})
