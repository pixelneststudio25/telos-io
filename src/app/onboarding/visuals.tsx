import { useEffect, useState } from 'react'
import mountain from '../../assets/mountain.webp'
import { signInConfigured } from '../../lib/account'

const url = `url(${mountain})`
const fade = 'linear-gradient(#000 65%, transparent)'
const CROPS = { areas: ['150%', '50% 44%'], starters: ['210%', '42% 41%'], times: ['240%', '75% 55%'], name: ['170%', '8% 61%'], intention: ['135%', '50% 33%'], ready: ['110%', '50% 40%'] } as const
export const STAGE_H = 'clamp(150px, 28dvh, 260px)'

/** One mountain that stays put; the view travels across it from step to step. */
export function Stage({ step }: { step: keyof typeof CROPS }) {
  const [size, position] = CROPS[step]
  return <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 transition-[background-size,background-position] duration-700 ease-out dark:opacity-60" style={{ height: STAGE_H, backgroundImage: url, backgroundSize: size, backgroundPosition: position, maskImage: fade, WebkitMaskImage: fade }} />
}

export function WelcomeSky() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-x-5 inset-y-0 bg-cover bg-center" style={{ backgroundImage: url }}>
      <div className="absolute inset-0 opacity-30 mix-blend-color" style={{ background: '#2b7f93' }} />
    </div>
  )
}

const RETURNING = 'telos.oauth'

export function GoogleButton({ onProblem }: { onProblem: (text: string) => void }) {
  const [busy, setBusy] = useState(false)
  const fail = () => { setBusy(false); onProblem('Sign-in didn’t work. Check your connection and try again.') }
  useEffect(() => {
    try { if (!sessionStorage.getItem(RETURNING)) return; sessionStorage.removeItem(RETURNING) } catch { return }
    setBusy(true)
    void import('../../lib/authClient').then((a) => a.finishGoogleRedirect()).then((ok) => { if (ok) setBusy(false); else fail() }, fail)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const start = () => {
    setBusy(true); onProblem('')
    try { sessionStorage.setItem(RETURNING, '1') } catch { /* storage unavailable */ }
    void import('../../lib/authClient').then((a) => a.startGoogleRedirect()).then((ok) => { if (!ok) fail() }, fail)
  }
  if (!signInConfigured()) return null
  return (
    <button type="button" disabled={busy} onClick={start} className="flex h-14 w-full items-center justify-center gap-3 rounded-control bg-white font-semibold text-[#1f1f1f] disabled:opacity-70">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.900 2.4 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.100-.400-4.600H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6c4.500-4.200 7.200-10.400 7.200-17.600z"/><path fill="#FBBC05" d="M10.5 28.600c-.5-1.400-.800-3-.800-4.600s.3-3.200.800-4.600l-8-6.200C.900 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.900-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.2C6.500 42.600 14.600 48 24 48z"/></svg>
      {busy ? 'Signing in…' : 'Continue with Google'}
    </button>
  )
}
