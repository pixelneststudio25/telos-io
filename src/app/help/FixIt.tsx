import { useEffect, useState, type ReactNode } from 'react'
import { askPermission, permissionState, refreshNativePermission } from '../../lib/reminders'
import { failureCopy, sendTestNotification } from '../../lib/pushDiagnostics'
import { SYNC_TEXT, useSyncStatus } from '../../lib/syncStatus'
import { signInConfigured, useAccount } from '../../lib/account'
import { isNative } from '../../lib/native'
import { useStore, type Store } from '../../state/store'
import { useLeagueGlance } from '../today/useLeagueGlance'

export const FIXABLE = ['reminder', 'on', 'test', 'sync', 'backup', 'score']

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return <li className="flex items-start gap-3 leading-6"><span className={`help-icon ${ok ? '' : 'help-warn'}`} aria-label={ok ? 'Fine' : 'Needs attention'}>{ok ? '✓' : '!'}</span><span className="pt-0.5">{children}</span></li>
}
const button = 'btn btn-secondary mt-3 min-h-12 w-full'

function Reminders({ store }: { store: Store }) {
  const { data } = useStore(store)
  const [permission, setPermission] = useState(permissionState)
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const refresh = () => { if (isNative()) void refreshNativePermission().then(setPermission); else setPermission(permissionState()) }
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])
  const on = data.settings.remindersOn
  const timed = data.habits.filter((h) => h.reminder && !h.archivedAt).length
  const allowed = permission === 'granted'
  const test = async () => {
    setBusy(true)
    const r = await sendTestNotification(store)
    setResult(r.ok ? 'Test sent. It should arrive in a moment.' : failureCopy[r.reason])
    setBusy(false)
  }
  return <>
    <ul className="grid gap-2">
      <Check ok={allowed}>{allowed ? 'Notifications are allowed.' : permission === 'denied' ? 'Notifications are blocked. Allow Telos in your phone or browser settings, then come back.' : permission === 'unsupported' ? 'This browser can’t show notifications.' : 'Notifications aren’t allowed yet.'}</Check>
      <Check ok={on}>{on ? 'Reminders are on.' : 'Reminders are off.'}</Check>
      <Check ok={timed > 0}>{timed ? `Habits with their own reminder time: ${timed}.` : 'No habit has its own reminder time yet.'}</Check>
    </ul>
    {permission === 'default' && <button type="button" className={button} onClick={() => void askPermission().then(setPermission)}>Allow notifications</button>}
    {!on && <button type="button" className={button} onClick={() => void store.updateSettings({ remindersOn: true })}>Turn reminders on</button>}
    {allowed && on && <button type="button" className={button} disabled={busy} onClick={() => void test()}>{busy ? 'Sending…' : 'Send a test notification'}</button>}
    {result && <p className="mt-2 text-sm" role="status">{result}</p>}
  </>
}

function Sync() {
  const account = useAccount()
  const status = useSyncStatus()
  if (!signInConfigured()) return null
  return <ul className="grid gap-2">
    <Check ok={!!account}>{account ? 'You’re signed in.' : 'You’re not signed in, so this device isn’t syncing.'}</Check>
    {account && <Check ok={status === 'synced' || status === 'syncing' || status === 'idle'}>{SYNC_TEXT[status]}</Check>}
  </ul>
}

function Backup({ store }: { store: Store }) {
  const at = useStore(store).data.settings.lastBackupAt
  return <ul><Check ok={!!at}>{at ? `Last backup: ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'You haven’t saved a backup file yet.'}</Check></ul>
}

function Score() {
  const card = useLeagueGlance()
  if (!card) return <p>Your numbers show here while you’re signed in and in a running league.</p>
  return <p><b>{card.name}</b>: your score is {card.score}%{card.rank ? `, rank ${card.rank}` : ''}.</p>
}

/** Checks the person's own setup and offers the fix beside the guide. */
export function FixIt({ id, store }: { id: string; store: Store }) {
  const body = id === 'sync' ? <Sync /> : id === 'backup' ? <Backup store={store} /> : id === 'score' ? <Score /> : <Reminders store={store} />
  return <section aria-label="Your setup" className="help-in mt-4 rounded-[14px] border border-[var(--line)] bg-surface p-4"><h2 className="serif mb-3 text-[20px]">Your setup right now</h2>{body}</section>
}
