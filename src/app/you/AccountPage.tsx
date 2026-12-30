import { BusyLabel } from '../../components/Busy'
import { GoogleButton } from '../../components/GoogleButton'
import pines from '../../assets/pines.webp'
import { Icon } from '../../icons'
import { useEffect, useState } from 'react'
import { setSignedOutNotice, useAccount, useSignedOutNotice } from '../../lib/account'
import { SYNC_TEXT, useConflict, useSyncStatus } from '../../lib/syncStatus'
import type { Data } from '../../domain/types'
import { MergeChoice } from './MergeChoice'
import { DeleteAccount } from './DeleteAccount'
import type { Store } from '../../state/store'

export function AccountPage({ store, phoneData }: { store: Store; phoneData: () => Data }) {
  const account = useAccount()
  const notice = useSignedOutNotice()
  const sync = useSyncStatus()
  const conflict = useConflict()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (account) setSignedOutNotice('') }, [account])

  const leave = async () => {
    setBusy(true)
    try { await (await import('../../lib/authClient')).signOut() } catch { setProblem('Couldn’t sign out. Please try again.') } finally { setBusy(false) }
  }

  if (account) {
    return (
      <div className="pb-8">
        <section className="rounded-card bg-surface p-5 text-center">
          {account.photo && <img src={account.photo} alt="" className="mx-auto size-20 rounded-full" />}
          <p className="serif mt-3 text-[22px] leading-7">{account.name || 'Signed in'}</p>
          <p className="mt-1 break-all text-sm text-muted">{account.email}</p>
        </section>
        <p role="status" className="mt-4 px-1 text-sm leading-5 text-muted">{SYNC_TEXT[sync]}</p>
        {conflict && <MergeChoice conflict={conflict} phoneData={phoneData} />}
        {problem && <p role="alert" className="mt-3 px-1 text-sm text-danger">{problem}</p>}
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void leave()} className="mt-4 h-14 w-full btn btn-secondary"><BusyLabel busy={busy} working="Signing out…">Sign out</BusyLabel></button>
        <p className="mt-4 px-1 text-sm leading-5 text-muted">To take your data with you, use Backup (everything) or CSV (spreadsheets) under Data on the You tab. Those files are your account export.</p>
        <DeleteAccount store={store} />
      </div>
    )
  }
  return (
    <div className="pb-8">
      <img src={pines} alt="" className="h-36 w-full rounded-card object-cover" />
      <h2 className="serif mt-4 px-1 text-[22px] leading-7">Take your climb with you</h2>
      <ul className="mt-3 space-y-2 px-1 text-[15px] leading-6">
        {['Use the same habits on your phone and computer', 'Get them back if you lose or change your phone', 'Keep going offline; it syncs when you’re back'].map((reason) => (
          <li key={reason} className="flex gap-3"><span className="mt-0.5 text-accent-text"><Icon name="check" size={18} /></span>{reason}</li>
        ))}
      </ul>
      {notice && <p role="status" className="mt-4 rounded-card bg-tint p-4 text-[15px] leading-6">{notice}</p>}
      <div className="mt-6"><GoogleButton from="account" onProblem={setProblem} /></div>
      {problem && <p role="alert" className="mt-3 px-1 text-sm text-danger">{problem}</p>}
      <p className="mt-4 text-center text-sm text-muted"><a className="underline" href="/privacy.html">Privacy policy</a></p>
    </div>
  )
}
