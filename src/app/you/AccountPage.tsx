import mountain from '../../assets/mountain.webp'
import { Icon } from '../../icons'
import { useEffect, useRef, useState } from 'react'
import { signInConfigured, useAccount } from '../../lib/account'
import { SYNC_TEXT, useConflict, useSyncStatus } from '../../lib/syncStatus'
import type { Data } from '../../domain/types'
import { MergeChoice } from './MergeChoice'

interface GoogleId {
  initialize(o: { client_id: string; nonce: string; callback: (r: { credential: string }) => void }): void
  renderButton(el: HTMLElement, o: Record<string, unknown>): void
}
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }

const loadGoogle = () => new Promise<GoogleId>((resolve, reject) => {
  if (window.google) return resolve(window.google.accounts.id)
  const script = document.createElement('script')
  script.src = 'https://accounts.google.com/gsi/client'
  script.onload = () => (window.google ? resolve(window.google.accounts.id) : reject(new Error('gsi')))
  script.onerror = () => { script.remove(); reject(new Error('gsi')) }
  document.head.appendChild(script)
})

export function AccountPage({ phoneData }: { phoneData: () => Data }) {
  const account = useAccount()
  const sync = useSyncStatus()
  const conflict = useConflict()
  const slot = useRef<HTMLDivElement>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (account || !signInConfigured()) return
    let alive = true
    void (async () => {
      try {
        const [auth, google] = await Promise.all([import('../../lib/authClient'), loadGoogle()])
        const nonce = await auth.makeNonce()
        if (!alive || !slot.current) return
        google.initialize({
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID!, nonce: nonce.hashed,
          callback: ({ credential }) => {
            setProblem('')
            void auth.signInWithGoogleToken(credential, nonce.raw).then((ok) => { if (!ok && alive) setProblem('Sign-in didn’t work. Please try again.') }, () => { if (alive) setProblem('Sign-in didn’t work. Check your connection and try again.') })
          },
        })
        google.renderButton(slot.current, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 280 })
      } catch { if (alive) setProblem('Couldn’t reach Google. Check your connection, then open this page again.') }
    })()
    return () => { alive = false }
  }, [account])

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
        <button type="button" disabled={busy} onClick={() => void leave()} className="mt-4 h-14 w-full btn btn-secondary">Sign out</button>
      </div>
    )
  }
  return (
    <div className="pb-8">
      <img src={mountain} alt="" className="h-36 w-full rounded-card object-cover" />
      <h2 className="serif mt-4 px-1 text-[22px] leading-7">Take your climb with you</h2>
      <ul className="mt-3 space-y-2 px-1 text-[15px] leading-6">
        {['Use the same habits on your phone and computer', 'Get them back if you lose or change your phone', 'Keep going offline; it syncs when you’re back'].map((reason) => (
          <li key={reason} className="flex gap-3"><span className="mt-0.5 text-accent-text"><Icon name="check" size={18} /></span>{reason}</li>
        ))}
      </ul>
      <div ref={slot} className="mt-6 flex min-h-12 justify-center" />
      {problem && <p role="alert" className="mt-3 px-1 text-sm text-danger">{problem}</p>}
      <p className="mt-4 text-center text-sm text-muted"><a className="underline" href="/privacy.html">Privacy policy</a></p>
    </div>
  )
}
