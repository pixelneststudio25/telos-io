// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { YouScreen } from '../src/app/you/YouScreen'
import { rowValue } from '../src/app/you/pages'
import { emptyData } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith } from './helpers'

afterEach(cleanup)
let n = 0
async function mount(name = '') {
  const db = new TelosDB(`you-name-${n++}`)
  const data = dataWith({ settings: { ...emptyData().settings, name } })
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<YouScreen store={store} />)
  return store
}
const open = async () => { fireEvent.click(screen.getByText('Name', { selector: 'span' }).closest('button')!) ; return screen.findByLabelText('Your name') }

describe('You: Name', () => {
  it('sits in its own Profile group and shows a prompt when empty', async () => {
    await mount()
    expect(screen.getByText('Profile')).toBeTruthy()
    const row = screen.getByText('Name', { selector: 'span' }).closest('button')!
    expect(within(row).getByText('Add your name')).toBeTruthy()
  })
  it('shows the saved name as the row value', async () => {
    await mount('Ada Obi')
    const row = screen.getByText('Name', { selector: 'span' }).closest('button')!
    expect(within(row).getByText('Ada Obi')).toBeTruthy()
  })
  it('applies as you type, and the preview shows the first name and initial', async () => {
    const store = await mount()
    const input = await open()
    fireEvent.change(input, { target: { value: 'Ada Obi' } })
    expect(screen.getByTestId('name-preview').textContent).toMatch(/^Good (morning|afternoon|evening), Ada$/)
    await waitFor(() => expect(store.getSnapshot().data.settings.name).toBe('Ada Obi'))
    expect(screen.getByText('A', { selector: 'span[aria-hidden="true"]' })).toBeTruthy()
  })
  it('clearing the name empties the setting and falls back to the T', async () => {
    const store = await mount('Ada')
    const input = await open()
    fireEvent.change(input, { target: { value: '' } })
    await waitFor(() => expect(store.getSnapshot().data.settings.name).toBe(''))
    expect(screen.getByText('T', { selector: 'span[aria-hidden="true"]' })).toBeTruthy()
  })
  it('limits the name to 40 characters', async () => {
    const store = await mount()
    const input = await open()
    fireEvent.change(input, { target: { value: 'N'.repeat(60) } })
    await waitFor(() => expect(store.getSnapshot().data.settings.name).toHaveLength(40))
  })
  it('rowValue reads the name or the prompt', () => {
    expect(rowValue('name', dataWith({ settings: { ...emptyData().settings, name: ' Ada ' } }), '2026-12-06')).toBe('Ada')
    expect(rowValue('name', dataWith(), '2026-12-06')).toBe('Add your name')
  })
})
