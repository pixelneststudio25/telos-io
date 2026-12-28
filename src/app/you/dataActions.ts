import { toKey } from '../../domain/dates'
import type { Data, DateKey } from '../../domain/types'
import { buildCsv, buildReflectionsCsv } from '../../lib/csv'
import { downloadText } from '../../lib/download'
import { BackupError, parseBackup, serializeBackup } from '../../state/backup'
import type { Store } from '../../state/store'

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024
export const NUDGE_AFTER_DAYS = 7

export const backupFileName = (now = new Date()) => `telos-backup-${toKey(now)}.json`
export const csvFileName = (now = new Date()) => `telos-habits-${toKey(now)}.csv`
export const reflectionsCsvFileName = (now = new Date()) => `telos-reflections-${toKey(now)}.csv`

/** Whole days since the last backup, or null if there has never been one (or the date is unreadable). */
export function backupAgeDays(lastBackupAt: string | undefined, now = new Date()): number | null {
  if (!lastBackupAt) return null
  const t = Date.parse(lastBackupAt)
  if (Number.isNaN(t)) return null
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000))
}

/** The weekly back-up nudge. Only when there is history worth losing, and never backed up or the last one is a week old. */
export function backupNudge(data: Data, now = new Date()): { due: boolean; days: number | null } {
  const days = backupAgeDays(data.settings.lastBackupAt, now)
  const hasHistory = data.logs.length > 0
  return { due: hasHistory && (days === null || days >= NUDGE_AFTER_DAYS), days }
}

/** Download a backup whose own lastBackupAt matches its contents, then record the date. Throws if the download fails. */
export async function backUpNow(store: Store, now = new Date()): Promise<void> {
  const data = store.getSnapshot().data
  const stamp = now.toISOString()
  await downloadText(backupFileName(now), serializeBackup({ ...data, settings: { ...data.settings, lastBackupAt: stamp } }, now), 'application/json')
  await store.updateSettings({ lastBackupAt: stamp })
}

/** Download the CSV. A byte-order mark leads the file so Excel reads accents and non-Latin names correctly. */
export function exportCsv(data: Data, now = new Date()): void | Promise<void> {
  return downloadText(csvFileName(now), '﻿' + buildCsv(data), 'text/csv')
}

/** Download the reflections CSV, with the same byte-order mark. */
export function exportReflectionsCsv(data: Data, now = new Date()): void | Promise<void> {
  return downloadText(reflectionsCsvFileName(now), '﻿' + buildReflectionsCsv(data), 'text/csv')
}

/** Read and validate a picked file. Throws BackupError with a plain message; nothing is changed. */
export async function readBackupFile(file: { size: number; text(): Promise<string> }, today: DateKey): Promise<Data> {
  if (file.size > MAX_BACKUP_BYTES) throw new BackupError('That file is too large to be a Telos backup')
  let text: string
  try { text = await file.text() } catch { throw new BackupError('Couldn’t read that file') }
  return parseBackup(text, today)
}

/** iPhone or iPad Safari that has not been added to the Home Screen: the case where site data can be cleared. */
export function isIosBrowserTab(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '', standalone?: boolean): boolean {
  const ios = /iPhone|iPad|iPod/.test(ua)
  const installed = standalone ?? (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)
  return ios && !installed
}
