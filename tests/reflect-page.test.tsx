// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YouScreen } from '../src/app/you/YouScreen'
import { ToastProvider } from '../src/components/Toast'
import { dayPrompt } from '../src/domain/reflectPrompts'
import type { Reflection } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith } from './helpers'

const download = vi.hoisted(() => vi.fn())
vi.mock('../src/lib/download', () => ({ downloadText: (...a: unknown[]) => { download(...a) } }))

const TODAY = '2026-12-05'
const today = dayPrompt(TODAY)
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })
beforeEach(() => { download.mockReset(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T09:00:00`)) })

const r = (p: Partial<Reflection> = {}): Reflection => ({ id: 'r1', date: '2026-12-02', promptId: 'day-helped', chips: [], text: 'First words.', createdAt: '2026-12-02T20:00:00.000Z', updatedAt: '2026-12-02T20:00:00.000Z', ...p })
let n = 0
async function mount(reflections: Reflection[] = []) {
  const db = new TelosDB(`reflect-page-${n++}`)
  const data = dataWith({ reflections })
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<ToastProvider><YouScreen store={store} /></ToastProvider>)
  return store
}
const openPage = async () => { fireEvent.click(screen.getByRole('button', { name: /^Reflections/ })); await screen.findByTestId('reflect-today') }
const items = () => screen.queryAllByTestId('reflect-item')
const mem = (s: Store) => s.getSnapshot().data.reflections

describe('Reflections on the You hub', () => {
  it('has its own group and a row that says None, then the count of live answers', async () => {
    await mount()
    expect(screen.getByRole('heading', { level: 2, name: 'Reflect' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Reflections.*None/ })).toBeTruthy()
    cleanup()
    await mount([r(), r({ id: 'r2' }), r({ id: 'gone', text: '', deletedAt: '2026-12-03T08:00:00.000Z' })])
    expect(screen.getByRole('button', { name: /^Reflections.*2/ })).toBeTruthy()
  })
})

describe('the Reflections page', () => {
  it('shows today’s prompt with Write, and a plain empty state', async () => {
    await mount()
    await openPage()
    expect(within(screen.getByTestId('reflect-today')).getByText(today.title)).toBeTruthy()
    expect(within(screen.getByTestId('reflect-today')).getByRole('button', { name: 'Write' })).toBeTruthy()
    expect(screen.getByText(/No reflections yet/)).toBeTruthy()
    expect(items()).toHaveLength(0)
  })
  it('Write opens the sheet for today’s prompt, saves, and the answer shows in the card and the list', async () => {
    const store = await mount()
    await openPage()
    fireEvent.click(screen.getByRole('button', { name: 'Write' }))
    expect(await screen.findByRole('dialog', { name: today.title })).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Quiet morning helped.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(mem(store)).toHaveLength(1))
    expect(mem(store)[0]).toMatchObject({ date: TODAY, promptId: today.id, text: 'Quiet morning helped.' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByTestId('reflect-today-answer').textContent).toBe('Quiet morning helped.')
    expect(items()).toHaveLength(1)
  })
  it('once today’s prompt is answered the card says Edit and no duplicate is made', async () => {
    const store = await mount([r({ id: 'mine', date: TODAY, promptId: today.id, text: 'Already wrote this.' })])
    await openPage()
    expect(screen.queryByRole('button', { name: 'Write' })).toBeNull()
    fireEvent.click(within(screen.getByTestId('reflect-today')).getByRole('button', { name: 'Edit' }))
    const box = await screen.findByRole('textbox')
    expect((box as HTMLTextAreaElement).value).toBe('Already wrote this.')
    fireEvent.change(box, { target: { value: 'Changed my mind.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(mem(store)[0].text).toBe('Changed my mind.'))
    expect(mem(store)).toHaveLength(1)
  })
  it('lists newest first with the prompt and date, and names an unknown prompt "Reflection"', async () => {
    await mount([r({ id: 'old', date: '2026-11-20', text: 'Older' }), r({ id: 'new', date: '2026-12-04', text: 'Newer' }), r({ id: 'odd', date: '2026-12-01', promptId: 'from-the-future', text: 'From elsewhere' })])
    await openPage()
    expect(items().map((i) => within(i).getByText(/Older|Newer|From elsewhere/).textContent)).toEqual(['Newer', 'From elsewhere', 'Older'])
    expect(within(items()[1]).getByText('Reflection')).toBeTruthy()
    expect(within(items()[0]).getByText('What helped you today?')).toBeTruthy()
  })
  it('hides deleted answers', async () => {
    await mount([r({ id: 'gone', text: '', deletedAt: '2026-12-03T08:00:00.000Z' }), r({ id: 'live', text: 'Still here' })])
    await openPage()
    expect(items()).toHaveLength(1)
  })
  it('edits an older answer from its menu', async () => {
    const store = await mount([r()])
    await openPage()
    fireEvent.click(screen.getByRole('button', { name: 'Reflection actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    const box = await screen.findByRole('textbox')
    fireEvent.change(box, { target: { value: 'Rewritten.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(mem(store)[0].text).toBe('Rewritten.'))
    expect(mem(store)[0].date).toBe('2026-12-02')
  })
  it('delete clears the words, hides it, and Undo brings the original back', async () => {
    const store = await mount([r({ chips: ['plan'] })])
    await openPage()
    fireEvent.click(screen.getByRole('button', { name: 'Reflection actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    await waitFor(() => expect(items()).toHaveLength(0))
    expect(mem(store)[0]).toMatchObject({ text: '', chips: [] })
    expect(mem(store)[0].deletedAt).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(items()).toHaveLength(1))
    expect(mem(store)[0]).toMatchObject({ text: 'First words.', chips: ['plan'], deletedAt: null })
  })
})

describe('reflections in the data pages', () => {
  it('the CSV page offers a second file with its own count, and downloads it', async () => {
    await mount([r(), r({ id: 'gone', text: '', deletedAt: '2026-12-03T08:00:00.000Z' })])
    fireEvent.click(screen.getByRole('button', { name: /^Export CSV/ }))
    expect(screen.getByTestId('reflections-csv-count').textContent).toBe('1 reflection ready.')
    fireEvent.click(screen.getByRole('button', { name: 'Download reflections CSV' }))
    const [name, text, mime] = download.mock.calls[0]
    expect(name).toBe('telos-reflections-2026-12-05.csv')
    expect(mime).toBe('text/csv')
    expect(text.startsWith('﻿date,prompt,chips,text')).toBe(true)
    expect(text).toContain('First words.')
  })
  it('is disabled when there are none, while the habit file stays as it was', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: /^Export CSV/ }))
    expect((screen.getByRole('button', { name: 'Download reflections CSV' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('reflections-csv-count').textContent).toBe('No reflections yet.')
    expect(screen.getByTestId('csv-count').textContent).toBe('Nothing logged yet.')
  })
  it('the Backup page says reflections are included and an older app cannot open it', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: /^Back up now/ }))
    expect(screen.getByText(/reflections, Seasons/)).toBeTruthy()
    expect(screen.getByText(/older copy of Telos can’t open it/)).toBeTruthy()
  })
})
