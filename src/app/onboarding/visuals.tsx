import { useEffect, useRef } from 'react'
import mountain from '../../assets/mountain.webp'
import { signInConfigured } from '../../lib/account'

const url = `url(${mountain})`
const fade = 'linear-gradient(#000 45%, transparent)'
const CROPS = { areas: ['150%', '50% 44%'], starters: ['220%', '42% 41%'], name: ['170%', '8% 61%'], intention: ['130%', '50% 33%'] } as const

/** The same mountain behind every step, each from its own distance. */
export function Band({ step }: { step: keyof typeof CROPS }) {
  const [size, position] = CROPS[step]
  return <div aria-hidden="true" className="pointer-events-none -mx-5 h-32 dark:opacity-60" style={{ backgroundImage: url, backgroundSize: size, backgroundPosition: position, maskImage: fade, WebkitMaskImage: fade }} />
}

export function WelcomeSky() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-x-5 inset-y-0 bg-cover bg-center" style={{ backgroundImage: url }}>
      <div className="absolute inset-0 opacity-30 mix-blend-color" style={{ background: '#2b7f93' }} />
    </div>
  )
}

/** Google’s own button: the sign-in used here only returns a token through it. */
export function GoogleButton({ onProblem }: { onProblem: (text: string) => void }) {
  const slot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!signInConfigured()) return
    let alive = true
    const fail = () => { if (alive) onProblem('Sign-in didn’t work. Check your connection and try again.') }
    void (async () => {
      const auth = await import('../../lib/authClient')
      if (!window.google) await new Promise<void>((resolve, reject) => {
        const s = document.createElement('script')
        s.src = 'https://accounts.google.com/gsi/client'
        s.onload = () => resolve()
        s.onerror = () => { s.remove(); reject(new Error('gsi')) }
        document.head.appendChild(s)
      })
      const nonce = await auth.makeNonce()
      const google = window.google?.accounts.id
      if (!alive || !slot.current || !google) return
      google.initialize({ client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID!, nonce: nonce.hashed, callback: ({ credential }) => { onProblem(''); void auth.signInWithGoogleToken(credential, nonce.raw).then((ok) => { if (!ok) fail() }, fail) } })
      google.renderButton(slot.current, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 300 })
    })().catch(fail)
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return signInConfigured() ? <div ref={slot} className="flex min-h-11 justify-center" /> : null
}
