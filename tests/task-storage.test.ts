import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { fromItems, toItems } from '../src/domain/syncRecords'
import { emptyData } from '../src/domain/types'
import { loadAll, replaceAll, TelosDB } from '../src/state/db'

const task = { id: 'a', title: 'Rent', date: '2027-02-01', level: 'normal' as const, repeat: 'monthly' as const, day: 1 }

describe('task storage', () => {
  it('syncs each task as its own record', () => {
    const items = toItems({ ...emptyData(), tasks: [task] })
    expect(items.get('task/a')).toEqual(task)
    expect(fromItems(items, emptyData()).tasks).toEqual([task])
  })
  it('survives a save, a reload and a restore', async () => {
    const db = new TelosDB(`tasks-${Math.random()}`)
    await replaceAll(db, { ...emptyData(), tasks: [task] })
    expect((await loadAll(db)).tasks).toEqual([task])
  })
})
