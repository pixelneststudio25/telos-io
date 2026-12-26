import { useEffect, useState } from 'react'
import mountain from '../../assets/mountain.webp'
import { signInConfigured } from '../../lib/account'

const url = `url(${mountain})`
const fade = 'linear-gradient(#000 65%, transparent)'
/** Image height over width. */
const RATIO = 1672 / 941
/** Each step's view: zoom (image width over header width), the point of the image looked at, and where down the header it sits. */
const CROPS = {
  areas: { zoom: 1.5, x: 0.5, y: 0.43, at: 0.55 },
  starters: { zoom: 2.1, x: 0.44, y: 0.43, at: 0.55 },
  name: { zoom: 1.5, x: 0.36, y: 0.55, at: 0.7 },
  intention: { zoom: 1.35, x: 0.58, y: 0.45, at: 0.6 },
  ready: { zoom: 1.15, x: 0.47, y: 0.4, at: 0.55 }, // the summit
} as const

const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v))

/** One mountain that stays put; the view travels across it, and it grows to the height the step leaves free. */
export function Stage({ step, width, height }: { step: keyof typeof CROPS; width: number; height: number }) {
  const c = CROPS[step]
  const w = width * c.zoom
  const h = w * RATIO
  const x = clamp(width / 2 - c.x * w, width - w)
  const y = clamp(height * c.at - c.y * h, height - h)
  // A short header would cut the mountain to a strip, so it steps aside.
  const tooShort = height < 200
  return <div aria-hidden="true" data-testid="stage" data-hidden={tooShort || undefined} className={`${tooShort ? 'invisible' : ''} pointer-events-none absolute inset-x-0 top-0 bg-no-repeat transition-[background-size,background-position,height] duration-500 ease-out motion-reduce:transition-none dark:opacity-60`} style={{ height, backgroundImage: url, backgroundSize: `${w}px ${h}px`, backgroundPosition: `${x}px ${y}px`, maskImage: fade, WebkitMaskImage: fade }} />
}

export function WelcomeSky() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-x-5 inset-y-0 bg-cover bg-center" style={{ backgroundImage: url }}>
      <div className="absolute inset-0 opacity-30 mix-blend-color" style={{ background: '#2b7f93' }} />
    </div>
  )
}

export function GoogleButton({ onProblem }: { onProblem: (text: string) => void }) {
  const [busy, setBusy] = useState(false)
  const fail = () => { setBusy(false); onProblem('Sign-in didn’t work. Check your connection and try again.') }
  useEffect(() => {
    try { if (!sessionStorage.getItem('telos.oauth')) return } catch { return }
    void import('../../lib/googleRedirect').then((g) => g.finishGoogle()).then((ok) => { if (ok === false) fail() }, fail)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Back from Google can restore this page from the browser's cache with the button still spinning.
  useEffect(() => {
    const reset = () => setBusy(false)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])
  const start = () => {
    setBusy(true); onProblem('')
    void import('../../lib/googleRedirect').then((g) => g.startGoogle()).catch(fail)
  }
  if (!signInConfigured()) return null
  return (
    <button type="button" disabled={busy} aria-busy={busy} onClick={start} className="flex h-14 w-full items-center justify-center gap-3 rounded-control bg-white font-semibold text-[#1f1f1f]">
      {busy ? <span aria-hidden="true" data-testid="google-spinner" className="size-5 animate-spin rounded-full border-2 border-[#1f1f1f]/20 border-t-[#1f1f1f] motion-reduce:animate-none" /> : (
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.900 2.4 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.100-.400-4.600H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6c4.500-4.200 7.200-10.400 7.200-17.600z"/><path fill="#FBBC05" d="M10.5 28.600c-.5-1.400-.800-3-.800-4.600s.3-3.200.800-4.600l-8-6.200C.900 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.900-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.2C6.500 42.600 14.600 48 24 48z"/></svg>
      )}
      Continue with Google
    </button>
  )
}
