import { BusyLabel, useBusy } from '../../components/Busy'
import { useState } from 'react'
import { ConfirmSheet } from '../../components/settings'
import { useToast } from '../../components/Toast'
import type { Store } from '../../state/store'
import { backUpNow } from './dataActions'

const PROBLEM = {
  offline: 'Deleting your account needs a connection. Nothing was changed.',
  failed: 'Couldn’t delete your account. Check your connection and try again.',
}

export function DeleteAccount({ store }: { store: Store }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [backing, runBackup] = useBusy()
  const backup = async () => {
    try { await backUpNow(store); toast({ message: 'Backup saved to your downloads' }) } catch { toast({ message: 'Couldn’t create the backup. Try again.' }) }
  }
  const run = async () => {
    setBusy(true); setError('')
    let result: 'deleted' | 'offline' | 'failed' = 'failed'
    try { result = await (await import('../../lib/deleteAccount')).deleteAccount(store) } catch { /* shown below */ }
    setBusy(false); setOpen(false)
    if (result === 'deleted') toast({ message: 'Account deleted' })
    else setError(PROBLEM[result])
  }
  return (
    <section className="mt-10">
      <h3 className="px-1 text-[13px] font-semibold text-muted">Delete account</h3>
      <p className="mt-2 px-1 text-sm leading-5">Removes your account, its synced data and linked reminders from our server. The habits on this device stay; “Erase all data” is separate.</p>
      <button type="button" disabled={backing} aria-busy={backing} onClick={() => void runBackup(backup)} className="mt-4 h-14 w-full btn btn-secondary"><BusyLabel busy={backing} working="Preparing…">Back up first</BusyLabel></button>
      {error && <p role="alert" className="mt-3 rounded-card bg-tint p-4 text-[15px] leading-6 text-danger">{error}</p>}
      <button type="button" onClick={() => { setWord(''); setError(''); setOpen(true) }} className="mt-3 h-14 w-full rounded-control font-semibold text-danger">Delete account…</button>
      <ConfirmSheet open={open} onClose={() => { if (!busy) setOpen(false) }} danger title="Delete your account?" confirmLabel="Delete account" busy={busy} confirmDisabled={word.trim() !== 'DELETE'} onConfirm={() => void run()}
        body="Type DELETE to confirm. There is no Undo. Your other devices keep what they have and are signed out.">
        <label className="mt-4 block text-xs font-medium text-muted" htmlFor="delete-word">Type DELETE</label>
        <input id="delete-word" value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
          className="mt-1 h-12 w-full rounded-control bg-tint px-3 text-[16px] font-semibold tracking-wide" />
      </ConfirmSheet>
    </section>
  )
}
