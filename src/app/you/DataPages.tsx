import { BusyLabel, useBusy } from '../../components/Busy'
import { writeAccount, useAccount, signInConfigured } from '../../lib/account'
import { toKey } from '../../domain/dates'
import { useEffect, useRef, useState } from 'react'
import { GoalLine } from '../../components/GoalLine'
import { ConfirmSheet, SettingsGroup, SettingsRow } from '../../components/settings'
import { useToast } from '../../components/Toast'
import type { Data, DateKey } from '../../domain/types'
import { formatBytes, getStorageStatus, type StorageStatus } from '../../lib/storageStatus'
import { BackupError, summarize } from '../../state/backup'
import { requestPersistence } from '../../state/db'
import type { Store } from '../../state/store'
import { backUpNow, backupAgeDays, exportCsv, exportReflectionsCsv, isIosBrowserTab, NUDGE_AFTER_DAYS, readBackupFile } from './dataActions'

const primary = 'h-14 w-full btn btn-primary'
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function lastBackupText(at: string | undefined) {
  const days = backupAgeDays(at)
  if (days === null) return 'Never'
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`
}

export function BackupPage({ store, data }: { store: Store; data: Data }) {
  const signedIn = !!useAccount()
  const toast = useToast()
  const [busy, runBusy] = useBusy()
  const days = backupAgeDays(data.settings.lastBackupAt)
  const s = summarize(data)
  const run = () => runBusy(async () => {
    try { await backUpNow(store); toast({ message: 'Backup saved to your downloads' }) }
    catch { toast({ message: 'Couldn’t create the backup. Try again.' }) }
  })
  return (
    <div className="pb-8">
      <section className="rounded-card bg-surface p-5" data-testid="backup-status">
        <p className="text-xs font-semibold text-muted">Last backup</p>
        <p className="serif mt-1 text-[24px] leading-7">{lastBackupText(data.settings.lastBackupAt)}</p>
        <GoalLine value={days === null ? 0 : 1 - Math.min(days, NUDGE_AFTER_DAYS) / NUDGE_AFTER_DAYS} thick label="Backup freshness" className="mt-4" />
        <p className="mt-2 text-xs text-muted">The line empties over a week. Back up before it runs out.</p>
      </section>
      <p className="mt-5 px-1 text-[15px] leading-6 text-muted">{signedIn ? 'Your data is on this phone and in your account. ' : ''}A backup is one file with {plural(s.habits, 'habit')}, {plural(s.days, 'day')} of history, notes, reflections, Seasons, challenges and settings.</p>
      <div className="mt-5"><button type="button" disabled={busy} aria-busy={busy} onClick={() => void run()} className={primary}><BusyLabel busy={busy} working="Preparing…">Download backup</BusyLabel></button></div>
      <p className="mt-3 px-1 text-xs leading-5 text-muted">Keep the file somewhere other than this phone, such as your cloud drive or email.</p>
      <p className="mt-2 px-1 text-xs leading-5 text-muted">This backup format includes your reflections. An older copy of Telos can’t open it, so update the app before restoring on another phone.</p>
    </div>
  )
}

export function RestorePage({ store, today }: { store: Store; today: DateKey }) {
  const signedIn = !!useAccount()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Data | null>(null)
  const [busy, setBusy] = useState(false)
  const [reading, runRead] = useBusy(0)
  const pick = async (file: File | undefined) => {
    if (!file) return
    setError('')
    await runRead(async () => {
      try { setPending(await readBackupFile(file, today)) }
      catch (e) { setError(e instanceof BackupError ? e.message : 'Couldn’t read that file') }
    })
    if (input.current) input.current.value = ''
  }
  const confirm = async () => {
    if (!pending) return
    setBusy(true)
    const previous = await store.restoreFromBackup(pending)
    setBusy(false)
    setPending(null)
    if (!previous) { setError('Couldn’t restore that backup. Your data is unchanged.'); return }
    toast({ message: 'Backup restored', action: { label: 'Undo', onClick: () => { void store.restoreFromBackup(previous).then((r) => { if (!r) toast({ message: 'Couldn’t undo. Restore your own backup file instead.' }) }) } } })
  }
  const sum = pending ? summarize(pending) : null
  return (
    <div className="pb-8">
      <p className="px-1 text-[15px] leading-6 text-muted">Choose a Telos backup file. You will see what is in it before anything changes.</p>
      <input ref={input} type="file" accept=".json,application/json" aria-label="Backup file" className="sr-only" tabIndex={-1} onChange={(e) => void pick(e.target.files?.[0])} />
      <div className="mt-5"><button type="button" disabled={reading} aria-busy={reading} onClick={() => input.current?.click()} className={primary}><BusyLabel busy={reading} working="Reading file…">Choose backup file</BusyLabel></button></div>
      {error && <p role="alert" className="mt-4 rounded-card bg-tint p-4 text-[15px] leading-6 text-danger">{error}</p>}
      <p className="mt-4 px-1 text-xs leading-5 text-muted">Restoring replaces everything on this phone. You get an Undo for a few seconds afterwards.{signedIn && ' You’re signed in, so it replaces your synced data too: anything not in the backup is deleted on your other devices.'}</p>
      <ConfirmSheet open={!!pending} onClose={() => setPending(null)} title="Restore this backup?" confirmLabel="Replace my data" busy={busy} onConfirm={() => void confirm()}
        body={sum ? `This backup has ${plural(sum.habits, 'habit')} and ${plural(sum.days, 'day')} of history, and ${plural(pending!.seasons.length, 'Season')} and ${plural(pending!.challenges.length, 'challenge')}${pending!.reflections.length ? `, plus ${plural(pending!.reflections.filter((r) => !r.deletedAt).length, 'reflection')}` : ''}. It replaces everything on this phone${signedIn ? ' and in your account' : ''}.` : ''} />
    </div>
  )
}

export function CsvPage({ data }: { data: Data }) {
  const toast = useToast()
  const rows = data.logs.length
  const reflections = data.reflections.filter((r) => !r.deletedAt).length
  const [savingRows, runRows] = useBusy()
  const [savingNotes, runNotes] = useBusy()
  const goReflections = async () => { try { await exportReflectionsCsv(data); toast({ message: 'Reflections saved to your downloads' }) } catch { toast({ message: 'Couldn’t create the file. Try again.' }) } }
  const go = async () => { try { await exportCsv(data); toast({ message: 'CSV saved to your downloads' }) } catch { toast({ message: 'Couldn’t create the CSV. Try again.' }) } }
  return (
    <div className="pb-8">
      <p className="px-1 text-[15px] leading-6 text-muted">One row for each habit on each day you logged it, for spreadsheets. It does not include notes. Use a backup if you want to restore.</p>
      <p className="mt-4 px-1 text-sm font-medium" data-testid="csv-count">{rows === 0 ? 'Nothing logged yet.' : `${plural(rows, 'row')} ready.`}</p>
      <div className="mt-5"><button type="button" disabled={rows === 0 || savingRows} aria-busy={savingRows} onClick={() => void runRows(go)} className={primary}><BusyLabel busy={savingRows} working="Preparing…">Download CSV</BusyLabel></button></div>
      <p className="mt-8 px-1 text-[15px] leading-6 text-muted">Reflections download as their own file: date, prompt, quick starters and your words.</p>
      <p className="mt-4 px-1 text-sm font-medium" data-testid="reflections-csv-count">{reflections === 0 ? 'No reflections yet.' : `${plural(reflections, 'reflection')} ready.`}</p>
      <div className="mt-5"><button type="button" disabled={reflections === 0 || savingNotes} aria-busy={savingNotes} onClick={() => void runNotes(goReflections)} className={primary}><BusyLabel busy={savingNotes} working="Preparing…">Download reflections CSV</BusyLabel></button></div>
    </div>
  )
}

export function StoragePage() {
  const [st, setSt] = useState<StorageStatus | null>(null)
  const [asked, setAsked] = useState(false)
  const [protecting, runProtect] = useBusy()
  const load = () => { void getStorageStatus().then(setSt) }
  useEffect(load, [])
  if (!st) return <p className="px-1 text-muted" role="status">Checking…</p>
  const ask = async () => { await requestPersistence(); setAsked(true); load() }
  return (
    <div className="pb-8">
      <section className="rounded-card bg-surface p-5" data-testid="storage-card">
        <p className="text-xs font-semibold text-muted">Space used by Telos</p>
        <p className="serif mt-1 text-[24px] leading-7">{st.usage === null ? 'Unknown' : formatBytes(st.usage)}</p>
        <GoalLine value={st.fraction ?? 0} thick label="Storage used" className="mt-4" />
        <p className="mt-2 text-xs text-muted">{st.quota === null ? 'This browser can’t say how much room there is.' : `of ${formatBytes(st.quota)} this browser allows`}</p>
      </section>
      <SettingsGroup title="Protection">
        <SettingsRow label="Kept on this phone" value={st.persisted === null ? 'Can’t tell' : st.persisted ? 'Protected' : 'Not protected'} />
        {st.persisted === false && <div className="p-4"><button type="button" disabled={protecting} aria-busy={protecting} onClick={() => void runProtect(ask)} className="h-12 w-full btn btn-secondary"><BusyLabel busy={protecting} working="Asking…">Ask the browser to protect it</BusyLabel></button>{asked && <p role="status" className="mt-2 text-sm text-muted">The browser said no. Installing Telos and backing up weekly are your best protection.</p>}</div>}
      </SettingsGroup>
      {isIosBrowserTab() && <p className="mt-4 rounded-card bg-tint p-4 text-[15px] leading-6" data-testid="ios-note">On iPhone, Safari can clear a website’s data after about 7 days without use. Tap Share, then Add to Home Screen, to install Telos, and back up weekly.</p>}
      {!st.supported && <p className="mt-4 px-1 text-sm text-muted">This browser can’t report storage. Back up regularly.</p>}
    </div>
  )
}

export function FreshStartPage({ store, onDone }: { store: Store; onDone: () => void }) {
  const account = useAccount()
  const accountId = signInConfigured() ? account?.id : undefined
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true); setError('')
    const fail = (text: string) => { setError(text); setOpen(false); setBusy(false) }
    if (accountId && navigator.onLine === false) return fail('You’re signed in, so this needs a connection. Nothing was changed.')
    try { await backUpNow(store) } catch { return fail('Couldn’t save a backup, so nothing was changed.') }
    if (accountId) {
      try {
        const [f, s, a] = await Promise.all([import('../../lib/freshStart'), import('../../lib/sync'), import('../../lib/authClient')])
        await f.freshStartAccount(store, accountId, a.supabaseRemote(), s.dexieState())
      } catch (e) {
        return fail((e as Error)?.message === 'needs-choice' ? 'Open Account and choose how to combine your data first. Nothing was changed.' : 'Couldn’t reach your account. Check your connection and try again.')
      }
    } else if (!(await store.freshStart(toKey(new Date())))) return fail('Couldn’t start again. Nothing was changed.')
    setBusy(false); setOpen(false)
    toast({ message: 'Fresh start done' })
    onDone()
  }
  return (
    <div className="pb-8">
      <p className="px-1 text-[15px] leading-6">Your habits stay. Your history begins again from today{accountId ? ', on every device' : ''}.</p>
      <section className="mt-4 rounded-card bg-surface p-4">
        <h3 className="text-xs font-semibold text-muted">Clears</h3>
        <p className="mt-1 text-sm leading-5">History, shields and challenges. Streaks, badges and level. A running timer.</p>
        <h3 className="mt-3 text-xs font-semibold text-muted">Keeps</h3>
        <p className="mt-1 text-sm leading-5">Habits, checklists and Seasons. Reminders and settings. Day notes, habit notes and reflections.</p>
      </section>
      <p className="mt-4 px-1 text-sm leading-5 text-muted">There is no Undo. A backup is downloaded first, and restoring that file is the only way back{accountId ? '. Restoring brings the old history into your account again' : ''}.</p>
      {error && <p role="alert" className="mt-4 rounded-card bg-tint p-4 text-[15px] leading-6 text-danger">{error}</p>}
      <button type="button" onClick={() => { setWord(''); setError(''); setOpen(true) }} className={`mt-5 ${primary}`}>Fresh start…</button>
      <ConfirmSheet open={open} onClose={() => { if (!busy) setOpen(false) }} title="Start again?" confirmLabel="Back up and start again" busy={busy} confirmDisabled={word.trim() !== 'FRESH'} onConfirm={() => void run()}
        body="Type FRESH to confirm. There is no Undo.">
        <label className="mt-4 block text-xs font-medium text-muted" htmlFor="fresh-word">Type FRESH</label>
        <input id="fresh-word" value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
          className="mt-1 h-12 w-full rounded-control bg-tint px-3 text-[16px] font-semibold tracking-wide" />
      </ConfirmSheet>
    </div>
  )
}

export function ErasePage({ store, data, onDone }: { store: Store; data: Data; onDone: () => void }) {
  const signedIn = !!useAccount()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [backing, runBackup] = useBusy()
  const s = summarize(data)
  const backup = () => runBackup(async () => {
    try { await backUpNow(store); toast({ message: 'Backup saved. Now you can erase safely.' }) } catch { toast({ message: 'Couldn’t create the backup. Try again.' }) }
  })
  const erase = async () => {
    setBusy(true)
    const ok = await store.eraseAll()
    setBusy(false)
    if (!ok) { toast({ message: 'Couldn’t erase. Nothing was changed.' }); return }
    setOpen(false); setWord('')
    writeAccount(null) // the stored sign-in was just cleared; update the tab photo too
    toast({ message: 'All data erased' })
    onDone()
  }
  return (
    <div className="pb-8">
      <p className="px-1 text-[15px] leading-6">This removes {plural(s.habits, 'habit')}, {plural(s.days, 'day')} of history, notes, Seasons, challenges and settings from this phone. It can’t be undone.</p>
      {signedIn && <p className="mt-2 px-1 text-sm leading-5">This clears this phone only and signs you out. Your account’s copy stays, so signing in again brings it back.</p>}
      <p className="mt-2 px-1 text-sm text-muted">Last backup: {lastBackupText(data.settings.lastBackupAt)}.</p>
      <div className="mt-5"><button type="button" disabled={backing} aria-busy={backing} onClick={() => void backup()} className={primary}><BusyLabel busy={backing} working="Preparing…">Back up first</BusyLabel></button></div>
      <button type="button" onClick={() => { setWord(''); setOpen(true) }} className="mt-3 h-14 w-full rounded-control font-semibold text-danger">Erase all data…</button>
      <ConfirmSheet open={open} onClose={() => setOpen(false)} danger title="Erase everything?" confirmLabel="Erase all data" busy={busy} confirmDisabled={word.trim() !== 'DELETE'} onConfirm={() => void erase()}
        body="Type DELETE to confirm. Your habits, history, reflections and settings will be gone from this phone.">
        <label className="mt-4 block text-xs font-medium text-muted" htmlFor="erase-word">Type DELETE</label>
        <input id="erase-word" value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
          className="mt-1 h-12 w-full rounded-control bg-tint px-3 text-[16px] font-semibold tracking-wide" />
      </ConfirmSheet>
    </div>
  )
}
