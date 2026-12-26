// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YouScreen } from '../src/app/you/YouScreen'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, habit } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T09:00:00')) })

let n = 0
async function mount(patch: Parameters<typeof dataWith>[0] = {}) {
  const db = new TelosDB(`reminders-ui-${n++}`)
  const data = dataWith(patch)
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<YouScreen store={store} />)
  fireEvent.click(screen.getByRole('button', { name: /^Reminders/ }))
  return store
}
const settings = (s: Store) => s.getSnapshot().data.settings
const stubNotification = (permission: string, request = vi.fn(async () => permission)) => {
  vi.stubGlobal('Notification', Object.assign(function () {}, { permission, requestPermission: request }))
  return request
}

describe('Reminders page', () => {
  it('says plainly when notifications are not available', async () => {
    await mount()
    expect(within(screen.getByTestId('reminder-status')).getByText(/not available/i)).toBeTruthy()
  })

  it('asks for permission only when the person taps, and shows the new state', async () => {
    const request = stubNotification('default')
    await mount()
    expect(request).not.toHaveBeenCalled()
    expect(within(screen.getByTestId('reminder-status')).getByText('Not asked yet')).toBeTruthy()
    stubNotification('granted', request)
    fireEvent.click(screen.getByRole('button', { name: 'Allow notifications' }))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(within(screen.getByTestId('reminder-status')).getByText('Notifications are allowed')).toBeTruthy())
  })

  it('explains how to unblock when denied', async () => {
    stubNotification('denied')
    await mount()
    const card = screen.getByTestId('reminder-status')
    expect(within(card).getByText('Notifications are blocked')).toBeTruthy()
    expect(within(card).getByText(/site settings/i)).toBeTruthy()
    expect(within(card).queryByRole('button')).toBeNull()
  })

  it('turning Reminders on saves it and asks the browser when not yet asked', async () => {
    const request = stubNotification('default')
    const store = await mount()
    fireEvent.click(screen.getByRole('switch', { name: 'Reminders' }))
    await waitFor(() => expect(settings(store).remindersOn).toBe(true))
    await waitFor(() => expect(request).toHaveBeenCalled())
  })

  it('lists active habits only, and switching one on gives it a time from its part of day', async () => {
    const store = await mount({ habits: [habit({ id: 'a', name: 'Evening read', timeOfDay: 'evening' }), habit({ id: 'b', name: 'Old one', archivedAt: '2026-11-20', order: 1 })] })
    expect(screen.queryByText('Old one')).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: 'Evening read' }))
    await waitFor(() => expect(store.getSnapshot().data.habits.find((h) => h.id === 'a')?.reminder).toBe('20:00'))
    expect(screen.getByRole('button', { name: /^Reminder time/ }).textContent).toContain('8:00 PM')
    fireEvent.click(screen.getByRole('switch', { name: 'Evening read' }))
    await waitFor(() => expect(store.getSnapshot().data.habits.find((h) => h.id === 'a')?.reminder).toBeUndefined())
  })

  it('changes a habit time on the wheels', async () => {
    const store = await mount({ habits: [habit({ id: 'a', name: 'Walk', reminder: '07:00' })] })
    fireEvent.click(screen.getByRole('button', { name: /^Reminder time/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(within(dialog).getByRole('listbox', { name: 'Hour' })).getByRole('option', { name: '9' }))
    fireEvent.click(within(within(dialog).getByRole('listbox', { name: 'Minute' })).getByRole('option', { name: '30' }))
    fireEvent.click(within(within(dialog).getByRole('listbox', { name: 'Period' })).getByRole('option', { name: 'PM' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(store.getSnapshot().data.habits[0].reminder).toBe('21:30'))
  })

  it('quiet hours switch on with a default window and can be edited and switched off', async () => {
    const store = await mount()
    fireEvent.click(screen.getByRole('switch', { name: 'Quiet hours' }))
    await waitFor(() => expect(settings(store).quiet).toEqual({ from: '22:00', to: '07:00' }))
    expect(screen.getByText('10:00 PM')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Until/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(within(dialog).getByRole('listbox', { name: 'Hour' })).getByRole('option', { name: '6' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(settings(store).quiet).toEqual({ from: '22:00', to: '06:00' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Quiet hours' }))
    await waitFor(() => expect(settings(store).quiet).toBeUndefined())
  })

  it('sets the daily summary time and the weekly recap day and time', async () => {
    const store = await mount()
    expect(screen.getByRole('button', { name: /^Summary time/ }).textContent).toContain('8:00 PM')
    expect(screen.getByText('Sunday, 6:00 PM')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Day and time/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(within(dialog).getByRole('listbox', { name: 'Day' })).getByRole('option', { name: 'Fri' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(settings(store).recapDay).toBe(5))
    expect(settings(store).recapTime).toBe('18:00')
  })

  it('saves the timer alert and hide names toggles, and states the vibration facts', async () => {
    const store = await mount()
    fireEvent.click(screen.getByRole('switch', { name: 'Timer alert' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Hide habit names in notifications' }))
    await waitFor(() => { expect(settings(store).timerAlert).toBe(true); expect(settings(store).hideNames).toBe(true) })
    expect(screen.getByText(/asks Android to vibrate/)).toBeTruthy()
    expect(screen.getByText(/iPhone uses its system sound/)).toBeTruthy()
  })

  it('is honest that delivery is not live in a build without the push settings', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', ''); vi.stubEnv('VITE_SUPABASE_ANON_KEY', ''); vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '')
    await mount()
    expect(screen.getByText(/Reminders aren’t being sent from here yet/)).toBeTruthy()
  })

  it('drops that line when the build has the push settings', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon'); vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'key')
    await mount()
    expect(screen.queryByText(/Reminders aren’t being sent from here yet/)).toBeNull()
  })
})
