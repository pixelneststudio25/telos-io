import { useState } from 'react'
import { useToast } from '../components/Toast'
import type { IosKind } from '../lib/install'

const icon = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, className: 'size-6 shrink-0' } as const

const ShareIcon = () => (
  <svg {...icon}><path d="M12 15V4" /><path d="M8.5 7.5 12 4l3.5 3.5" /><path d="M7 11H6a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-1" /></svg>
)
const PlusSquareIcon = () => (
  <svg {...icon}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8.5v7M8.5 12h7" /></svg>
)

/** The two things to look for, drawn the way iPhone shows them. Decorative: the numbered steps say the same in words. */
function Illustration() {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 rounded-card bg-surface p-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-tint text-accent"><ShareIcon /></span>
      <span className="text-muted">→</span>
      <span className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-control bg-tint px-3 py-3 text-[15px] font-medium">
        <span className="truncate">Add to Home Screen</span><PlusSquareIcon />
      </span>
    </div>
  )
}

/**
 * Add to Home Screen, step by step. Safari gets the illustrated steps. Other iPhone browsers and the browsers inside
 * other apps cannot be relied on, so they are sent to Safari with a link to copy.
 */
export function IosGuide({ kind }: { kind: IosKind }) {
  const [note, setNote] = useState('')
  const toast = useToast()
  const url = typeof window === 'undefined' ? '' : window.location.origin
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast({ message: 'Link copied' }) } catch { setNote('Press and hold the link to copy it.') }
  }

  if (kind === 'safari') {
    return (
      <div data-testid="install-guide-safari">
        <Illustration />
        <ol className="mt-4 list-decimal space-y-2 px-6 text-[15px] leading-6">
          <li>Tap the Share button in Safari’s toolbar.</li>
          <li>Scroll down and tap Add to Home Screen.</li>
          <li>Tap Add, then open Telos from its new icon.</li>
        </ol>
        <p className="mt-3 px-1 text-sm leading-5 text-muted">Reminders need this, and Safari won’t clear your habits.</p>
      </div>
    )
  }
  return (
    <div data-testid="install-guide-other">
      <p className="px-1 text-[15px] leading-6">{kind === 'webview' ? 'This browser lives inside another app, so it can’t add Telos to your Home Screen. Safari can.' : 'Adding Telos to your Home Screen works best from Safari.'}</p>
      <ol className="mt-3 list-decimal space-y-2 px-6 text-[15px] leading-6">
        <li>Copy the link below.</li>
        <li>Open Safari and paste it in the address bar.</li>
        <li>Tap Share, then Add to Home Screen.</li>
      </ol>
      <p className="mt-3 select-all break-all rounded-control bg-surface px-3 py-3 text-[15px]">{url}</p>
      <button type="button" onClick={() => { void copy() }} className="mt-2 h-12 w-full rounded-control bg-tint font-semibold">Copy link</button>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 px-1 text-sm text-muted">{note}</p>
    </div>
  )
}
