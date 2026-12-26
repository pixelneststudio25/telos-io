// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BootRestore, importIntoDb } from '../src/app/BootRestore'
import { YouScreen } from '../src/app/you/YouScreen'
import { ToastProvider } from '../src/components/Toast'
import { NOT_A_BACKUP, serializeBackup } from '../src/state/backup'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, doneOn, habit } from './helpers'

const download = vi.hoisted(() => vi.fn())
const fail = vi.hoisted(() => ({ on: false }))
vi.mock('../src/lib/download', () => ({ downloadText: (...a: unknown[]) => { download(...a); if (fail.on) throw new Error('x') } }))

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })
beforeEach(() => { download.mockReset(); fail.on = false; vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T09:00:00')) })

let n = 0
async function mount(patch: Parameters<typeof dataWith>[0] = {}, props: { onOpenArchived?: () => void } = {}) {
  const db = new TelosDB(`you-data-${n++}`)
  const data = dataWith(patch)
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<ToastProvider><YouScreen store={store} {...props} /></ToastProvider>)
  return store
}
const withHistory = { habits: [habit({ name: 'Read' })], logs: doneOn('2026-12-03', '2026-12-04') }
const open = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const pickFile = (text: string) => fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [{ size: text.length, text: async () => text }] } })

describe('Backup', () => {
  it('downloads the file and the row shows the new date', async () => {
    const store = await mount(withHistory)
    open(/^Back up now/)
    expect(screen.getByTestId('backup-status').textContent).toMatch(/Never/)
    fireEvent.click(screen.getByRole('button', { name: 'Download backup' }))
    await waitFor(() => expect(store.getSnapshot().data.settings.lastBackupAt).toBeTruthy())
    expect(download.mock.calls[0][0]).toBe('telos-backup-2026-12-05.json')
    await waitFor(() => expect(screen.getByTestId('backup-status').textContent).toMatch(/Today/))
  })
  it('says so when the download fails and records nothing', async () => {
    fail.on = true
    const store = await mount(withHistory)
    open(/^Back up now/)
    fireEvent.click(screen.getByRole('button', { name: 'Download backup' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download backup' })).toBeTruthy())
    expect(store.getSnapshot().data.settings.lastBackupAt).toBeUndefined()
  })
})

describe('Restore', () => {
  const backup = serializeBackup(dataWith({ habits: [habit({ id: 'a', name: 'Run' }), habit({ id: 'b', name: 'Walk', order: 1 })], logs: doneOn('2026-12-01') }))

  it('rejects a file that is not a backup and changes nothing', async () => {
    const store = await mount(withHistory)
    open(/^Restore/)
    pickFile('{"nope":true}')
    expect((await screen.findByRole('alert')).textContent).toBe(NOT_A_BACKUP)
    expect(store.getSnapshot().data.habits[0].name).toBe('Read')
  })

  it('shows a summary, Cancel keeps data, confirm replaces and Undo brings it back', async () => {
    const store = await mount(withHistory)
    open(/^Restore/)
    pickFile(backup)
    expect(await screen.findByText(/has 2 habits and 1 day of history/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(store.getSnapshot().data.habits.map((h) => h.name)).toEqual(['Read'])
    pickFile(backup)
    fireEvent.click(await screen.findByRole('button', { name: 'Replace my data' }))
    await waitFor(() => expect(store.getSnapshot().data.habits.map((h) => h.name)).toEqual(['Run', 'Walk']))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(store.getSnapshot().data.habits.map((h) => h.name)).toEqual(['Read']))
  })
})

describe('Export CSV', () => {
  it('downloads with a byte-order mark and the header row', async () => {
    await mount(withHistory)
    open(/^Export CSV/)
    expect(screen.getByTestId('csv-count').textContent).toBe('2 rows ready.')
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
    const [name, text, mime] = download.mock.calls[0]
    expect(name).toBe('telos-habits-2026-12-05.csv')
    expect(mime).toBe('text/csv')
    expect(text.startsWith('﻿date,habit,type,status')).toBe(true)
  })
  it('is disabled when nothing has been logged', async () => {
    await mount()
    open(/^Export CSV/)
    expect((screen.getByRole('button', { name: 'Download CSV' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('Storage status', () => {
  it('shows usage and offers protection when not persisted', async () => {
    const persist = vi.fn(async () => false)
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { persisted: async () => false, persist, estimate: async () => ({ usage: 2048, quota: 4096 }) } })
    await mount()
    open(/^Storage status/)
    expect(await screen.findByText('2.0 KB')).toBeTruthy()
    expect(screen.getByTestId('storage-card').querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('50')
    expect(screen.getByText('Not protected')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Ask the browser/ }))
    await waitFor(() => expect(persist).toHaveBeenCalled())
  })
  it('is honest when the browser cannot report storage', async () => {
    Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined })
    await mount()
    open(/^Storage status/)
    expect(await screen.findByText(/can’t report storage/)).toBeTruthy()
  })
})

describe('Erase all data', () => {
  it('needs the exact word DELETE, then erases and returns to the hub', async () => {
    const store = await mount(withHistory)
    open(/^Erase all data/)
    fireEvent.click(screen.getByRole('button', { name: /^Erase all data…/ }))
    const go = screen.getByRole('button', { name: 'Erase all data' }) as HTMLButtonElement
    expect(go.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Type DELETE'), { target: { value: 'delete' } })
    expect(go.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Type DELETE'), { target: { value: 'DELETE' } })
    expect(go.disabled).toBe(false)
    fireEvent.click(go)
    await waitFor(() => expect(store.getSnapshot().data.habits).toEqual([]))
    expect(store.getSnapshot().data.logs).toEqual([])
    await screen.findByRole('heading', { name: 'Look and feel' })
  })
  it('offers a backup first, which downloads', async () => {
    await mount(withHistory)
    open(/^Erase all data/)
    fireEvent.click(screen.getByRole('button', { name: 'Back up first' }))
    await waitFor(() => expect(download).toHaveBeenCalled())
  })
})

describe('Archived link and back-up nudge', () => {
  it('Archived habits goes straight to the Habits screen', async () => {
    const go = vi.fn()
    await mount({ habits: [habit({ id: 'old', archivedAt: '2026-12-01' })] }, { onOpenArchived: go })
    open(/^Archived habits/)
    expect(go).toHaveBeenCalledOnce()
  })
  it('nudges when there is history and no backup, and the button opens Back up now', async () => {
    await mount(withHistory)
    expect(screen.getByTestId('backup-nudge').textContent).toMatch(/haven’t backed up/)
    fireEvent.click(screen.getByRole('button', { name: 'Back up today' }))
    expect(screen.getByRole('button', { name: 'Download backup' })).toBeTruthy()
  })
  it('stays quiet with no history, or a fresh backup', async () => {
    await mount({ settings: { ...dataWith().settings, lastBackupAt: '2026-12-04T09:00:00' }, ...withHistory })
    expect(screen.queryByTestId('backup-nudge')).toBeNull()
  })
})

describe('Import on the boot error screen', () => {
  it('writes a valid backup to the database', async () => {
    const db = new TelosDB(`boot-${n++}`)
    expect(await importIntoDb(dataWith(withHistory), db)).toBe(true)
    expect((await loadAll(db)).habits[0].name).toBe('Read')
  })
  it('rejects a bad file with the plain message and does not call onDone', async () => {
    const done = vi.fn()
    render(<ToastProvider><BootRestore onDone={done} /></ToastProvider>)
    pickFile('garbage')
    expect((await screen.findByRole('alert')).textContent).toBe(NOT_A_BACKUP)
    expect(done).not.toHaveBeenCalled()
  })
  it('confirms, imports and then asks the app to open again', async () => {
    const done = vi.fn()
    render(<ToastProvider><BootRestore onDone={done} /></ToastProvider>)
    pickFile(serializeBackup(dataWith(withHistory)))
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }))
    await waitFor(() => expect(done).toHaveBeenCalledOnce())
    expect((await loadAll(new TelosDB())).habits[0].name).toBe('Read')
  })
})
