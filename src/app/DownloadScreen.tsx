import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { pushLayer } from '../lib/backstack'

/** Covers the whole app while an update downloads, so nothing underneath can be tapped. */
export function DownloadScreen({ percent }: { percent: number | null }) {
  // Back is swallowed: each time it uses up the layer, a fresh one is pushed.
  const [backs, setBacks] = useState(0)
  useEffect(() => pushLayer(() => setBacks((n) => n + 1)), [backs])
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    return () => root?.removeAttribute('inert')
  }, [])
  return createPortal(
    <div role="alertdialog" aria-modal="true" aria-label="Downloading Telos" className="download-screen">
      <div className="download-spin"><i aria-hidden="true" /><img src="/favicon.svg" alt="" /></div>
      <p className="serif text-[28px] leading-9">Downloading Telos</p>
      {percent !== null && <p className="serif text-[44px] leading-none tabular-nums">{percent}%</p>}
      <div role="progressbar" aria-label="Download progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined} className="download-bar">
        <span style={{ transform: `scaleX(${(percent ?? 0) / 100})` }} />
      </div>
      <p className="max-w-[30ch] text-sm leading-6 opacity-90">When it finishes, open it with Package installer.</p>
    </div>,
    document.body,
  )
}
