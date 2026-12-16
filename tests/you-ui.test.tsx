// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YouScreen } from '../src/app/you/YouScreen'
import { rowValue } from '../src/app/you/pages'
import { emptyData } from '../src/domain/types'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, habit } from './helpers'

afterEach(() => { cleanup(); vi.useRealTimers() })
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T09:00:00')) })

let n = 0
async function mount(patch: Parameters<typeof dataWith>[0] = {}) {
  const db = new TelosDB(`you-ui-${n++}`)
  const data = dataWith(patch)
  await replaceAll(db, data)
  const store = new Store(db, data)
  render(<YouScreen store={store} />)
  return store
}

describe('You hub', () => {
  it('shows the seven groups in order, with Erase last and on its own', async () => {
    await mount()
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual(['Profile', 'Reflect', 'Experience', 'Reminders', 'Data', 'Seasons and Pause', 'About'])
    const all = screen.getAllByRole('button').map((b) => b.textContent ?? '')
    expect(all[all.length - 1]).toContain('Erase all data')
  })

  it('has no Account, Sign out or Sync rows', async () => {
    await mount()
    for (const word of [/account/i, /sign out/i, /sync/i]) expect(screen.queryByText(word)).toBeNull()
  })

  it('shows live values from settings', async () => {
    await mount({ habits: [habit({ id: 'old', archivedAt: '2026-12-01' })], settings: { ...emptyData().settings, theme: 'dark', reward: 'quiet', weekStart: 0, haptics: false, addSide: 'left', remindersOn: true } })
    const val = (label: string) => within(screen.getByText(label, { selector: 'span' }).closest('button')!).getAllByText(/./).map((e) => e.textContent).filter((t) => t !== label)[0]
    expect(val('Appearance')).toBe('Dark')
    expect(val('Reward style')).toBe('Quiet')
    expect(val('Week starts on')).toBe('Sunday')
    expect(val('Haptics')).toBe('Off')
    expect(val('Add button side')).toBe('Left')
    expect(val('Reminders')).toBe('On')
    expect(val('Back up now')).toBe('Never')
    expect(val('Archived habits')).toBe('1')
  })

  it('pushes a page, moves focus to its title, and comes back', async () => {
    await mount()
    fireEvent.click(screen.getByText('Appearance', { selector: 'span' }).closest('button')!)
    const title = screen.getByRole('heading', { level: 1, name: 'Appearance' })
    expect(document.activeElement).toBe(title)
    expect(screen.queryByText('Experience')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByText('Experience')).toBeTruthy()
  })
})

describe('row values', () => {
  const today = '2026-12-05'
  it('describes Pause as off, scheduled or on', () => {
    const d = (pause?: { from: string; to?: string }) => dataWith({ settings: { ...emptyData().settings, pause } })
    expect(rowValue('pause', d(), today)).toBe('Off')
    expect(rowValue('pause', d({ from: '2026-12-10' }), today)).toBe('Scheduled')
    expect(rowValue('pause', d({ from: '2026-12-01' }), today)).toBe('On')
    expect(rowValue('pause', d({ from: '2026-12-01', to: '2026-12-04' }), today)).toBe('Off')
    expect(rowValue('pause', d({ from: '2026-12-01', to: '2026-12-05' }), today)).toBe('On')
  })
  it('shows the last backup date or Never', () => {
    const at = (lastBackupAt?: string) => dataWith({ settings: { ...emptyData().settings, lastBackupAt } })
    expect(rowValue('backup', at(), today)).toBe('Never')
    expect(rowValue('backup', at('not a date'), today)).toBe('Never')
    expect(rowValue('backup', at('2026-12-03T12:00:00'), today)).toBe('Dec 3')
  })
})
