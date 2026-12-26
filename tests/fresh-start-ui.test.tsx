// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FreshStartPage } from '../src/app/you/DataPages'
import { ToastProvider } from '../src/components/Toast'
import { downloadText } from '../src/lib/download'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, doneOn, habit } from './helpers'

vi.mock('../src/lib/download', () => ({ downloadText: vi.fn() }))
afterEach(() => { cleanup(); vi.mocked(downloadText).mockReset() })

let n = 0
async function mount() {
  const db = new TelosDB(`fresh-ui-${n++}`)
  const data = dataWith({ habits: [habit()], logs: doneOn('2026-12-01') })
  await replaceAll(db, data)
  const store = new Store(db, data)
  const done = vi.fn()
  render(<ToastProvider><FreshStartPage store={store} onDone={done} /></ToastProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Fresh start…' }))
  return { store, done }
}
const confirm = () => screen.getByRole('button', { name: 'Back up and start again' }) as HTMLButtonElement
const type = (v: string) => fireEvent.change(screen.getByLabelText('Type FRESH'), { target: { value: v } })

describe('Fresh start screen', () => {
  it('needs FRESH typed, downloads a backup with the history, then clears it', async () => {
    const { store, done } = await mount()
    type('fres'); expect(confirm().disabled).toBe(true)
    type('FRESH'); fireEvent.click(confirm())
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(JSON.parse(vi.mocked(downloadText).mock.calls[0][1]).data.logs).toHaveLength(1)
    expect(store.getSnapshot().data.logs).toEqual([])
  })
  it('stops when the backup cannot be saved', async () => {
    vi.mocked(downloadText).mockImplementation(() => { throw new Error('blocked') })
    const { store, done } = await mount()
    type('FRESH'); fireEvent.click(confirm())
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t save a backup, so nothing was changed.')
    expect(store.getSnapshot().data.logs).toHaveLength(1)
    expect(done).not.toHaveBeenCalled()
  })
})
