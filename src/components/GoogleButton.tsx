import { useEffect, useState } from 'react'
import { signInConfigured } from '../lib/account'
import type { Pending } from '../lib/googlePending'

export const SIGN_IN_FAILED = 'Sign-in didn’t work. Check your connection and try again.'

/** The one sign-in button, used on Welcome and on the Account page. The G keeps Google's own colours. */
export function GoogleButton({ onProblem, from = 'welcome' }: { onProblem: (text: string) => void; from?: Pending['from'] }) {
  const [busy, setBusy] = useState(false)
  const fail = () => { setBusy(false); onProblem(SIGN_IN_FAILED) }
  // Back from Google can restore this page from the browser's cache with the button still spinning.
  useEffect(() => {
    const reset = () => setBusy(false)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])
  const start = () => {
    if (navigator.onLine === false) return onProblem('You’re offline. Connect to the internet to sign in.')
    setBusy(true); onProblem('')
    void import('../lib/googleRedirect').then((g) => g.startGoogle(from)).then((r) => { if (r === 'cancelled') setBusy(false) }).catch(fail)
  }
  if (!signInConfigured()) return null
  return (
    <button type="button" disabled={busy} aria-busy={busy} onClick={start} className="relative flex h-14 w-full items-center justify-center rounded-control border border-black/10 bg-white px-14 font-semibold text-[#1f1f1f] shadow-[0_4px_0_#c9d3e3,0_10px_24px_rgb(13_27_56/0.14)] transition-[transform,box-shadow] active:translate-y-[3px] active:shadow-[0_1px_0_#c9d3e3] motion-reduce:transition-none">
      <span aria-hidden="true" className="absolute left-2 grid size-10 place-items-center rounded-[12px] bg-[#f1f4f9]">
        {busy ? <span data-testid="google-spinner" className="size-5 animate-spin rounded-full border-2 border-[#1f1f1f]/20 border-t-[#1f1f1f] motion-reduce:animate-none" /> : (
          <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.900 2.4 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.100-.400-4.600H24v9h12.900c-.6 3-2.300 5.500-4.800 7.2l7.700 6c4.500-4.2 7.200-10.400 7.200-17.6z"/><path fill="#FBBC05" d="M10.5 28.600c-.5-1.400-.8-3-.8-4.6s.3-3.2.8-4.600l-8-6.2C.9 16.500 0 20.100 0 24s.9 7.5 2.600 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.600 14.600 48 24 48z"/></svg>
        )}
      </span>
      Continue with Google
    </button>
  )
}
