// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runLaunchShortcut } from '../src/app/shortcuts'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, habit } from './helpers'

let n = 0
async function setup(url: string, habits = [habit({ id: 'a', name: 'Water' }), habit({ id: 'b', name: 'Read', order: 1 })]) {
  history.replaceState(null, '', url)
  const db = new TelosDB(`shortcut-${n++}`)
  const data = dataWith({ habits })
  await replaceAll(db, data)
  const store = new Store(db, data)
  const toast = vi.fn(); const openAdd = vi.fn()
  const now = new Date('2026-12-04T10:00:00')
  return { store, toast, openAdd, now }
}
const doneToday = (s: Store, id: string) => s.getSnapshot().data.logs.some((l) => l.habitId === id && l.date === '2026-12-04' && l.done)

describe('launch shortcuts', () => {
  beforeEach(() => history.replaceState(null, '', '/'))

  it('does nothing on a normal launch', async () => {
    const s = await setup('/')
    expect(runLaunchShortcut(s)).toBeNull()
    expect(s.openAdd).not.toHaveBeenCalled()
    expect(s.toast).not.toHaveBeenCalled()
  })

  it('/?add=1 opens the Add sheet once and clears the address', async () => {
    const s = await setup('/?add=1')
    expect(runLaunchShortcut(s)).toBe('add')
    expect(s.openAdd).toHaveBeenCalledTimes(1)
    expect(location.search).toBe('')
    expect(runLaunchShortcut(s)).toBeNull() // a reload does not repeat it
  })

  it('/?next=1 ticks the next habit and Undo puts it back', async () => {
    const s = await setup('/?next=1')
    expect(runLaunchShortcut(s)).toBe('next')
    expect(doneToday(s.store, 'a')).toBe(true)
    expect(doneToday(s.store, 'b')).toBe(false)
    expect(location.search).toBe('')
    const t = s.toast.mock.calls[0][0]
    expect(t.message).toBe('Done: Water')
    t.action.onClick()
    expect(doneToday(s.store, 'a')).toBe(false)
  })

  it('says so when nothing can be ticked with one tap', async () => {
    const s = await setup('/?next=1', [habit({ id: 'c', type: 'count', goal: 8 })])
    runLaunchShortcut(s)
    expect(s.toast).toHaveBeenCalledWith({ message: 'Nothing to tick with one tap' })
    expect(s.store.getSnapshot().data.logs).toEqual([])
  })
})
