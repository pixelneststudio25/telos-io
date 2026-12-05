import { beforeEach, describe, expect, it, vi } from 'vitest'
import { backUpNow, backupAgeDays, backupFileName, backupNudge, csvFileName, isIosBrowserTab, MAX_BACKUP_BYTES, readBackupFile } from '../src/app/you/dataActions'
import { BackupError, NOT_A_BACKUP, serializeBackup } from '../src/state/backup'
import { TelosDB, replaceAll } from '../src/state/db'
import { Store } from '../src/state/store'
import { dataWith, doneOn, habit } from './helpers'

const download = vi.hoisted(() => vi.fn())
const fail = vi.hoisted(() => ({ on: false }))
vi.mock('../src/lib/download', () => ({ downloadText: (...a: unknown[]) => { download(...a); if (fail.on) throw new Error('blocked') } }))
beforeEach(() => { download.mockReset(); fail.on = false })

const NOW = new Date('2026-12-05T09:00:00')
let n = 0
async function store(patch: Parameters<typeof dataWith>[0] = {}) {
  const db = new TelosDB(`da-${n++}`)
  const data = dataWith(patch)
  await replaceAll(db, data)
  return new Store(db, data)
}

describe('file names and ages', () => {
  it('names files with the local date', () => {
    expect(backupFileName(NOW)).toBe('telos-backup-2026-12-05.json')
    expect(csvFileName(NOW)).toBe('telos-habits-2026-12-05.csv')
  })
  it('counts whole days, and treats missing or broken dates as never', () => {
    expect(backupAgeDays(undefined, NOW)).toBeNull()
    expect(backupAgeDays('nonsense', NOW)).toBeNull()
    expect(backupAgeDays('2026-12-05T08:00:00', NOW)).toBe(0)
    expect(backupAgeDays('2026-11-28T09:00:00', NOW)).toBe(7)
  })
})

describe('weekly nudge', () => {
  const withLogs = { habits: [habit()], logs: doneOn('2026-12-04') }
  it('is due when there is history and no backup yet', () => expect(backupNudge(dataWith(withLogs), NOW)).toEqual({ due: true, days: null }))
  it('is quiet when there is nothing to lose', () => expect(backupNudge(dataWith({ habits: [habit()] }), NOW).due).toBe(false))
  it('is quiet for six days and due at seven', () => {
    const at = (iso: string) => dataWith({ ...withLogs, settings: { ...dataWith().settings, lastBackupAt: iso } })
    expect(backupNudge(at('2026-11-29T09:00:00'), NOW).due).toBe(false)
    expect(backupNudge(at('2026-11-28T09:00:00'), NOW)).toEqual({ due: true, days: 7 })
  })
})

describe('backing up', () => {
  it('downloads a file whose lastBackupAt matches, then records the date', async () => {
    const s = await store({ habits: [habit()], logs: doneOn('2026-12-04') })
    await backUpNow(s, NOW)
    const [name, text, mime] = download.mock.calls[0]
    expect(name).toBe('telos-backup-2026-12-05.json')
    expect(mime).toBe('application/json')
    expect(JSON.parse(text).data.settings.lastBackupAt).toBe(NOW.toISOString())
    expect(s.getSnapshot().data.settings.lastBackupAt).toBe(NOW.toISOString())
  })
  it('does not record a backup when the download fails', async () => {
    const s = await store()
    fail.on = true
    let failed = ''
    try { await backUpNow(s, NOW) } catch (e) { failed = (e as Error).message }
    expect(failed).toBe('blocked')
    expect(s.getSnapshot().data.settings.lastBackupAt).toBeUndefined()
  })
})

describe('reading a picked file', () => {
  const file = (text: string, size = text.length) => ({ size, text: async () => text })
  it('accepts a real backup', async () => {
    const d = await readBackupFile(file(serializeBackup(dataWith({ habits: [habit()] }))), '2026-12-05')
    expect(d.habits).toHaveLength(1)
  })
  it('rejects other files with the plain message', async () => {
    await expect(readBackupFile(file('{"hello":1}'), '2026-12-05')).rejects.toThrow(NOT_A_BACKUP)
    await expect(readBackupFile(file('not json'), '2026-12-05')).rejects.toBeInstanceOf(BackupError)
  })
  it('rejects a huge file before reading it', async () => {
    const text = vi.fn(async () => '')
    await expect(readBackupFile({ size: MAX_BACKUP_BYTES + 1, text }, '2026-12-05')).rejects.toBeInstanceOf(BackupError)
    expect(text).not.toHaveBeenCalled()
  })
})

describe('iPhone install note', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'
  it('shows for iPhone in a browser tab only', () => {
    expect(isIosBrowserTab(IPHONE, false)).toBe(true)
    expect(isIosBrowserTab(IPHONE, true)).toBe(false)
    expect(isIosBrowserTab('Mozilla/5.0 (Linux; Android 14)', false)).toBe(false)
  })
})
