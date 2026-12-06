import { useRef, useState } from 'react'
import { ConfirmSheet } from '../components/settings'
import { toKey } from '../domain/dates'
import type { Data } from '../domain/types'
import { BackupError, summarize } from '../state/backup'
import { TelosDB, replaceAll } from '../state/db'
import { readBackupFile } from './you/dataActions'

/** Writes a validated backup straight to the database. Used when the app could not open its data. */
export async function importIntoDb(data: Data, db: TelosDB = new TelosDB()): Promise<boolean> {
  try { await replaceAll(db, data); await db.kv.delete('timer'); return true } catch { return false }
}

/** On the "Couldn’t open your habits" screen: import a backup file, then try opening again. */
export function BootRestore({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = async (file: File | undefined) => {
    if (!file) return
    setError('')
    try { setPending(await readBackupFile(file, toKey(new Date()))) } catch (e) { setError(e instanceof BackupError ? e.message : 'Couldn’t read that file') }
    if (input.current) input.current.value = ''
  }
  const confirm = async () => {
    if (!pending) return
    setBusy(true)
    const ok = await importIntoDb(pending)
    setBusy(false)
    setPending(null)
    if (ok) onDone(); else setError('Couldn’t save that backup here. Your data is unchanged.')
  }
  const s = pending ? summarize(pending) : null
  return (
    <div className="mt-8">
      <p className="mx-auto mb-3 max-w-[32ch] text-sm text-muted">Have a Telos backup file? Import it instead.</p>
      <input ref={input} type="file" accept=".json,application/json" aria-label="Backup file" className="sr-only" tabIndex={-1} onChange={(e) => void pick(e.target.files?.[0])} />
      <button type="button" onClick={() => input.current?.click()} className="h-14 w-full rounded-control bg-tint font-semibold">Import a backup</button>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <ConfirmSheet open={!!pending} onClose={() => setPending(null)} title="Import this backup?" confirmLabel="Import" busy={busy} onConfirm={() => void confirm()}
        body={s ? `It has ${s.habits} ${s.habits === 1 ? 'habit' : 'habits'} and ${s.days} ${s.days === 1 ? 'day' : 'days'} of history. It replaces whatever is saved on this phone.` : ''} />
    </div>
  )
}
