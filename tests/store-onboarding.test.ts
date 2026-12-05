import { vi } from 'vitest'
import { isOnboarded } from '../src/domain/onboarding'
import { STARTERS, buildHabits } from '../src/domain/starters'
import { emptyData } from '../src/domain/types'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, habit } from './helpers'

let n = 0
async function make(data = emptyData(), onError: (e: unknown) => void = () => {}) {
  const db = new TelosDB(`onb-${n++}`)
  await replaceAll(db, data)
  return { db, store: new Store(db, data, null, onError) }
}
const picks = (...i: number[]) => buildHabits(i.map((x) => ({ starter: STARTERS[x], timeOfDay: 'anytime' as const })), '2026-12-06', (() => { let k = 0; return () => `s${n}-${k++}` })())

describe('store.completeOnboarding', () => {
  it('saves habits, name, intention and the flag together, in memory and in IndexedDB', async () => {
    const { db, store } = await make()
    expect(isOnboarded(store.getSnapshot().data)).toBe(false)
    expect(await store.completeOnboarding({ name: '  Ada Obi  ', intention: ' Be steady ', habits: picks(0, 5) })).toBe(true)
    const live = store.getSnapshot().data
    expect(live.habits.map((h) => h.order)).toEqual([0, 1])
    expect(live.settings).toMatchObject({ name: 'Ada Obi', intention: 'Be steady', onboarded: true })
    const saved = await loadAll(db)
    expect(saved.habits).toHaveLength(2)
    expect(saved.settings).toMatchObject({ name: 'Ada Obi', onboarded: true })
    expect(isOnboarded(saved)).toBe(true)
  })

  it('counts skipping everything as finishing setup', async () => {
    const { store } = await make()
    expect(await store.completeOnboarding({ name: '', habits: [] })).toBe(true)
    const d = store.getSnapshot().data
    expect(d.habits).toEqual([])
    expect(d.settings.onboarded).toBe(true)
    expect(d.settings.intention).toBeUndefined()
    expect(isOnboarded(d)).toBe(true)
  })

  it('adds after existing habits and keeps an existing name when replaying setup', async () => {
    const start = dataWith({ habits: [habit({ id: 'old', order: 3 })], settings: { ...emptyData().settings, name: 'Ada', onboarded: true } })
    const { store } = await make(start)
    await store.completeOnboarding({ name: '', habits: picks(1, 2) })
    const d = store.getSnapshot().data
    expect(d.habits.map((h) => h.order)).toEqual([3, 4, 5])
    expect(d.habits[0].id).toBe('old')
    expect(d.settings.name).toBe('Ada')
  })

  it('limits the name to 40 characters and the intention to 200', async () => {
    const { store } = await make()
    await store.completeOnboarding({ name: 'N'.repeat(60), intention: 'I'.repeat(300), habits: [] })
    const s = store.getSnapshot().data.settings
    expect(s.name).toHaveLength(40)
    expect(s.intention).toHaveLength(200)
  })

  it('changes nothing and returns false when the save fails', async () => {
    const onError = vi.fn()
    const { db, store } = await make(emptyData(), onError)
    vi.spyOn(db.habits, 'bulkPut').mockRejectedValue(new Error('disk full'))
    expect(await store.completeOnboarding({ name: 'Ada', habits: picks(0) })).toBe(false)
    expect(onError).toHaveBeenCalled()
    const d = store.getSnapshot().data
    expect(d.habits).toEqual([])
    expect(d.settings.onboarded).toBeUndefined()
    expect((await loadAll(db)).habits).toEqual([])
  })

  it('erase brings setup back', async () => {
    const { store } = await make()
    await store.completeOnboarding({ name: 'Ada', habits: picks(0) })
    expect(isOnboarded(store.getSnapshot().data)).toBe(true)
    await store.eraseAll({ removeItem: () => {} })
    expect(isOnboarded(store.getSnapshot().data)).toBe(false)
  })
})
