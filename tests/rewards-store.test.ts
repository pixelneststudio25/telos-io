// @vitest-environment jsdom
import Dexie from 'dexie'
import { parseBackup, serializeBackup, BACKUP_VERSION } from '../src/state/backup'
import { bootApp } from '../src/state/boot'
import { TelosDB, loadAll, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { emptyData } from '../src/domain/types'
import { pendingRewards } from '../src/domain/rewards'
import { dataWith, doneLogs, habit, span } from './helpers'

let n = 0
const make = async (data = dataWith({ habits: [habit({ id: 'a' })], logs: doneLogs('a', '2026-12-01') })) => {
  const db = new TelosDB(`rewards-${n++}`)
  await replaceAll(db, data)
  return { db, store: new Store(db, data) }
}
const seeded = (badgesSeen: string[] = [], levelSeen = 0) => ({ badgesSeen, levelSeen })

describe('boot', () => {
  beforeEach(async () => { await Dexie.delete('telos') })

  it('marks an existing account as having seen what it already holds, and saves that', async () => {
    const db = new TelosDB()
    await replaceAll(db, dataWith({ habits: [habit({ id: 'a' })], logs: doneLogs('a', '2026-12-01') }))
    db.close()
    const booted = await bootApp()
    expect(booted.data.settings.rewards?.badgesSeen).toContain('first-perfect-day')
    expect(pendingRewards(booted.data, '2026-12-10')).toEqual({ badges: [], level: null })
    expect((await loadAll(booted.db)).settings.rewards).toEqual(booted.data.settings.rewards)
    booted.db.close()
  })
  it('seeds a brand-new install with nothing, so its first win is not swallowed', async () => {
    const booted = await bootApp()
    expect(booted.data.settings.rewards).toEqual(seeded())
    booted.db.close()
  })
  it('leaves markers alone on the next launch', async () => {
    await bootApp().then((b) => b.db.close())
    const db = new TelosDB()
    const first = await loadAll(db)
    await db.kv.put({ key: 'settings', value: { ...first.settings, rewards: seeded(['streak-7'], 3) } })
    db.close()
    const again = await bootApp()
    expect(again.data.settings.rewards).toEqual(seeded(['streak-7'], 3))
    again.db.close()
  })
})

describe('markRewardsSeen', () => {
  it('adds badges without duplicates and saves them', async () => {
    const { db, store } = await make(dataWith({ settings: { ...emptyData().settings, rewards: seeded(['first-perfect-day']) } }))
    await store.markRewardsSeen({ badges: ['streak-7', 'first-perfect-day'] })
    expect(store.getSnapshot().data.settings.rewards?.badgesSeen).toEqual(['first-perfect-day', 'streak-7'])
    expect((await loadAll(db)).settings.rewards?.badgesSeen).toEqual(['first-perfect-day', 'streak-7'])
  })
  it('only ever raises the level', async () => {
    const { store } = await make(dataWith({ settings: { ...emptyData().settings, rewards: seeded([], 4) } }))
    await store.markRewardsSeen({ level: 2 })
    expect(store.getSnapshot().data.settings.rewards?.levelSeen).toBe(4)
    await store.markRewardsSeen({ level: 6 })
    expect(store.getSnapshot().data.settings.rewards?.levelSeen).toBe(6)
  })
  it('does nothing while no markers exist, so one badge cannot make the rest look new', async () => {
    const { store } = await make()
    await store.markRewardsSeen({ badges: ['streak-7'], level: 3 })
    expect(store.getSnapshot().data.settings.rewards).toBeUndefined()
  })
})

describe('restore and erase', () => {
  it('restoring a file that has no markers marks what it holds as seen', async () => {
    const { db, store } = await make(dataWith())
    const incoming = dataWith({ habits: [habit({ id: 'a' })], logs: doneLogs('a', ...span('2026-11-01', '2026-11-10')) })
    await store.restoreFromBackup(incoming)
    const rewards = store.getSnapshot().data.settings.rewards
    expect(rewards?.levelSeen).toBe(1)
    expect(rewards?.badgesSeen).toContain('first-perfect-day')
    expect((await loadAll(db)).settings.rewards).toEqual(rewards)
  })
  it('restoring a file that has markers keeps them as they are', async () => {
    const { store } = await make(dataWith())
    const incoming = dataWith({ habits: [habit({ id: 'a' })], logs: doneLogs('a', '2026-12-01'), settings: { ...emptyData().settings, rewards: seeded([], 0) } })
    await store.restoreFromBackup(incoming)
    expect(store.getSnapshot().data.settings.rewards).toEqual(seeded())
  })
  it('erasing leaves empty markers, so the first win after a fresh start is celebrated', async () => {
    const { store } = await make()
    await store.eraseAll({ removeItem: () => {} })
    expect(store.getSnapshot().data.settings.rewards).toEqual(seeded())
  })
})

describe('deleting archived habits', () => {
  it('lowers the derived level but not the level that was shown', async () => {
    const data = dataWith({ habits: [habit({ id: 'a', archivedAt: '2026-12-05' })], logs: doneLogs('a', ...span('2026-11-01', '2026-11-10')), settings: { ...emptyData().settings, rewards: seeded([], 1) } })
    const { store } = await make(data)
    await store.deleteArchivedHabits(['a'])
    const after = store.getSnapshot().data
    expect(after.logs).toHaveLength(0)
    expect(after.settings.rewards?.levelSeen).toBe(1)
    expect(pendingRewards(after, '2026-12-10').level).toBeNull()
  })
})

describe('backup', () => {
  it('keeps the markers through a backup and back, and stays version 6', () => {
    const data = dataWith({ settings: { ...emptyData().settings, rewards: seeded(['streak-7', 'from-a-newer-app'], 4) } })
    expect(JSON.parse(serializeBackup(data)).version).toBe(BACKUP_VERSION)
    expect(BACKUP_VERSION).toBe(7)
    expect(parseBackup(serializeBackup(data), '2026-12-10').settings.rewards).toEqual(seeded(['streak-7', 'from-a-newer-app'], 4))
  })
  it('accepts a file with no markers', () => {
    expect(parseBackup(serializeBackup(dataWith()), '2026-12-10').settings.rewards).toBeUndefined()
  })
  it('rejects markers that are the wrong shape', () => {
    const raw = JSON.parse(serializeBackup(dataWith()))
    raw.data.settings.rewards = { badgesSeen: 'nope', levelSeen: -1 }
    expect(() => parseBackup(JSON.stringify(raw), '2026-12-10')).toThrow()
  })
})
