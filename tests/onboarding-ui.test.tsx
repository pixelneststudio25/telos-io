// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YouScreen } from '../src/app/you/YouScreen'
import { OnboardingFlow } from '../src/app/onboarding/OnboardingFlow'
import { DRAFT_KEY, serializeDraft, emptyDraft } from '../src/app/onboarding/flow'
import { ToastProvider } from '../src/components/Toast'
import { isOnboarded } from '../src/domain/onboarding'
import { serializeBackup } from '../src/state/backup'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { emptyData, type Data } from '../src/domain/types'
import { dataWith, habit } from './helpers'

beforeEach(() => { sessionStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-06T09:00:00')) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

let n = 0
async function mount(opts: { mode?: 'first' | 'replay'; data?: Partial<Data>; onClose?: () => void } = {}) {
  const db = new TelosDB(`ob-ui-${n++}`)
  const data = dataWith(opts.data ?? {})
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<ToastProvider><OnboardingFlow store={store} mode={opts.mode ?? 'first'} onClose={opts.onClose} /></ToastProvider>)
  return { store, db }
}
const btn = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(btn(name))
const off = (name: string | RegExp) => (btn(name) as HTMLButtonElement).disabled
const heading = (name: string | RegExp) => screen.getByRole('heading', { level: 1, name })
const area = (name: RegExp) => fireEvent.click(screen.getByRole('checkbox', { name }))
const starter = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name }))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('Welcome', () => {
  it('offers Get started and a backup, and leads to Areas', async () => {
    await mount()
    expect(heading('What are you working toward?')).toBeTruthy()
    expect(btn('I have a backup')).toBeTruthy()
    click('Get started')
    expect(heading('What do you want to work on?')).toBeTruthy()
  })
})

describe('Areas and Starters', () => {
  it('keeps Continue off until an area is picked', async () => {
    await mount()
    click('Get started')
    expect(off('Continue')).toBe(true)
    area(/^Body/)
    expect(off('Continue')).toBe(false)
  })
  it('shows only the starters of the chosen areas and stops at five', async () => {
    await mount()
    click('Get started')
    area(/^Body/); area(/^Mind/)
    click('Continue')
    expect(heading('Pick a few to begin')).toBeTruthy()
    for (const name of ['Drink a glass of water', 'Drink 8 glasses of water', 'Walk for 20 minutes', 'Stretch for five minutes', 'Be in bed by 10:30 pm']) starter(name)
    expect(screen.getByText('That’s five. Remove one to pick another.')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Mind' }))
    starter('Take three slow breaths')
    expect(screen.getByRole('checkbox', { name: 'Take three slow breaths' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByRole('checkbox', { name: 'Read 10 pages' })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Body' }))
    starter('Walk for 20 minutes')
    fireEvent.click(screen.getByRole('tab', { name: 'Mind' }))
    starter('Take three slow breaths')
    expect(screen.getByRole('checkbox', { name: 'Take three slow breaths' }).getAttribute('aria-checked')).toBe('true')
  })
  it('keeps picks when you go Back and forward again', async () => {
    await mount()
    click('Get started'); area(/^Body/); click('Continue'); starter('Drink a glass of water')
    click('Back')
    expect(screen.getByRole('checkbox', { name: /^Body/ }).getAttribute('aria-checked')).toBe('true')
    click('Continue')
    expect(screen.getByRole('checkbox', { name: 'Drink a glass of water' }).getAttribute('aria-checked')).toBe('true')
  })
  it('Start blank goes straight to Name and numbers the steps', async () => {
    await mount()
    click('Get started'); click('Start blank')
    expect(heading('What should we call you?')).toBeTruthy()
    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
  })
})

describe('Name', () => {
  it('encourages a name: Continue is off until one is typed, and the avatar follows it', async () => {
    await mount()
    click('Get started'); click('Start blank')
    expect(off('Continue')).toBe(true)
    expect(screen.getByTestId('avatar-preview').textContent).toBe('T')
    type('Your name', 'ada obi')
    expect(off('Continue')).toBe(false)
    expect(screen.getByTestId('avatar-preview').textContent).toBe('A')
    expect(screen.getByTestId('greeting-preview').textContent).toMatch(/^Good (morning|afternoon|evening), ada$/)
  })
})

describe('Finishing', () => {
  it('saves the habits with their times, the name and the intention, and clears the draft', async () => {
    const { store, db } = await mount()
    click('Get started'); area(/^Body/); click('Continue')
    starter('Drink a glass of water')
    click('Continue')
    type('Your name', 'Ada'); click('Continue')
    expect(heading('Put it in one line')).toBeTruthy()
    expect(sessionStorage.getItem(DRAFT_KEY)).not.toBeNull()
    type('Your intention', 'Be steady'); click('Continue')
    click('When? Drink a glass of water: Anytime')
    fireEvent.click(screen.getByRole('radio', { name: 'Morning' }))
    expect(btn('When? Drink a glass of water: Morning')).toBeTruthy()
    click('Start Telos')
    await waitFor(() => expect(isOnboarded(store.getSnapshot().data)).toBe(true))
    const d = store.getSnapshot().data
    expect(d.habits).toHaveLength(1)
    expect(d.habits[0]).toMatchObject({ name: 'Drink a glass of water', timeOfDay: 'morning', createdAt: '2026-12-06' })
    expect(d.settings).toMatchObject({ name: 'Ada', intention: 'Be steady', onboarded: true })
    expect((await loadAll(db)).habits).toHaveLength(1)
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull()
  })
  it('lets you skip everything and still finish setup', async () => {
    const { store } = await mount()
    click('Get started'); click('Start blank'); click('Skip for now'); click('Skip for now'); click('Start Telos')
    await waitFor(() => expect(store.getSnapshot().data.settings.onboarded).toBe(true))
    const d = store.getSnapshot().data
    expect(d.habits).toEqual([])
    expect(d.settings.name).toBe('')
    expect(d.settings.intention).toBeUndefined()
  })
  it('says what happened when the save fails, changes nothing, and works on Try again', async () => {
    const { store, db } = await mount()
    click('Get started'); area(/^Body/); click('Continue'); starter('Drink a glass of water'); click('Continue')
    click('Skip for now'); click('Skip for now')
    const spy = vi.spyOn(db.habits, 'bulkPut').mockRejectedValue(new Error('disk full'))
    click('Start Telos')
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('Couldn’t save your setup')).toBeTruthy()
    expect(store.getSnapshot().data.settings.onboarded).toBeUndefined()
    expect(store.getSnapshot().data.habits).toEqual([])
    spy.mockRestore()
    click('Try again')
    await waitFor(() => expect(store.getSnapshot().data.settings.onboarded).toBe(true))
    expect(store.getSnapshot().data.habits).toHaveLength(1)
  })
})

describe('Resuming', () => {
  it('picks up an interrupted setup where it stopped', async () => {
    const draft = { ...emptyDraft(), areas: ['body' as const], picks: [{ id: 'body-glass', timeOfDay: 'evening' as const }], name: 'Ada' }
    sessionStorage.setItem(DRAFT_KEY, serializeDraft(draft, 'ready'))
    await mount()
    expect(heading(/set, Ada/)).toBeTruthy()
    
    expect(btn('When? Drink a glass of water: Evening')).toBeTruthy()
  })
  it('ignores a damaged draft', async () => {
    sessionStorage.setItem(DRAFT_KEY, '{oops')
    await mount()
    expect(heading('What are you working toward?')).toBeTruthy()
  })
})

describe('I have a backup', () => {
  const pickFile = (text: string) => fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [{ size: text.length, text: async () => text }] } })
  it('restores a file after confirming, and counts as set up', async () => {
    const { store } = await mount()
    pickFile(serializeBackup(dataWith({ habits: [habit({ id: 'kept' })] })))
    await screen.findByText('Import this backup?')
    click('Import')
    await waitFor(() => expect(store.getSnapshot().data.habits.map((h) => h.id)).toEqual(['kept']))
    expect(store.getSnapshot().data.settings.onboarded).toBe(true)
  })
  it('says so plainly when the file is not a backup, and changes nothing', async () => {
    const { store } = await mount()
    pickFile('{"nope":true}')
    expect((await screen.findByRole('alert')).textContent).toContain('isn\'t a Telos backup')
    expect(store.getSnapshot().data).toEqual(emptyData())
  })
})

describe('Replay setup', () => {
  const existing = { habits: [habit({ id: 'old', order: 2 })], settings: { ...emptyData().settings, name: 'Ada', onboarded: true } }
  it('starts at Areas, has no backup option, and closes from the close button', async () => {
    const onClose = vi.fn()
    await mount({ mode: 'replay', data: existing, onClose })
    expect(heading('What do you want to work on?')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'I have a backup' })).toBeNull()
    click('Close')
    expect(onClose).toHaveBeenCalled()
  })
  it('adds habits after the existing ones and keeps the name', async () => {
    const onClose = vi.fn()
    const { store } = await mount({ mode: 'replay', data: existing, onClose })
    area(/^Body/); click('Continue'); starter('Drink a glass of water'); click('Continue')
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Ada')
    click('Continue'); click('Skip for now'); click('Start Telos')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const d = store.getSnapshot().data
    expect(d.habits.map((h) => h.id)[0]).toBe('old')
    expect(d.habits).toHaveLength(2)
    expect(d.habits[1].order).toBe(3)
    expect(d.settings.name).toBe('Ada')
  })
  it('does not save a draft', async () => {
    await mount({ mode: 'replay', data: existing })
    area(/^Body/)
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull()
  })
})

describe('You: Replay setup row', () => {
  const mountYou = async (onReplaySetup?: () => void) => {
    const db = new TelosDB(`ob-you-${n++}`)
    const data = dataWith({ settings: { ...emptyData().settings, onboarded: true } })
    await replaceAll(db, data)
    render(<ToastProvider><YouScreen store={new Store(db, data)} onReplaySetup={onReplaySetup} /></ToastProvider>)
  }
  it('is in About and starts the replay', async () => {
    const start = vi.fn()
    await mountYou(start)
    click('Replay setup')
    expect(start).toHaveBeenCalledTimes(1)
  })
  it('is hidden when there is nothing to start', async () => {
    await mountYou()
    expect(screen.queryByText('Replay setup')).toBeNull()
  })
})
