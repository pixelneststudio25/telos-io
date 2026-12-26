// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/pushDiagnostics', async (orig) => {
  const real = await orig<typeof import('../src/lib/pushDiagnostics')>()
  return { ...real, readPushStatus: vi.fn(), sendTestNotification: vi.fn() }
})
import { readPushStatus, sendTestNotification } from '../src/lib/pushDiagnostics'
import { Troubleshooting } from '../src/app/you/RemindersPage'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith } from './helpers'

afterEach(() => { cleanup(); vi.clearAllMocks() })

async function mount() {
  const db = new TelosDB('troubleshoot-1')
  const data = dataWith({})
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<Troubleshooting store={store} permission="granted" />)
}

describe('Troubleshooting', () => {
  it('shows plain facts about this phone', async () => {
    vi.mocked(readPushStatus).mockResolvedValue({ permission: 'granted', configured: true, subscribed: false, last: { at: Date.now() - 5 * 60000, ok: false, error: 'db', code: '42501' } })
    await mount()
    await waitFor(() => expect(screen.getByText('Failed · 5 min ago')).toBeTruthy())
    expect(screen.getByText('Notification service set up').closest('[class*="min-h-16"]')?.textContent).toContain('Yes')
    expect(screen.getByText('This phone registered').closest('[class*="min-h-16"]')?.textContent).toContain('No')
  })

  it('reports a successful test', async () => {
    vi.mocked(readPushStatus).mockResolvedValue({ permission: 'granted', configured: true, subscribed: true, last: null })
    vi.mocked(sendTestNotification).mockResolvedValue({ ok: true })
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Send test notification' }))
    await waitFor(() => expect(screen.getByText(/Sent\. It should arrive/)).toBeTruthy())
  })

  it('explains a failed test, with the technical detail underneath', async () => {
    vi.mocked(readPushStatus).mockResolvedValue({ permission: 'granted', configured: true, subscribed: true, last: null })
    vi.mocked(sendTestNotification).mockResolvedValue({ ok: false, reason: 'register_failed', detail: 'HTTP 500 · db · 42501' })
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Send test notification' }))
    await waitFor(() => expect(screen.getByText('The notification service refused to save this phone.')).toBeTruthy())
    expect(screen.getByText('HTTP 500 · db · 42501')).toBeTruthy()
  })
})
