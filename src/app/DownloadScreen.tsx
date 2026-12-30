import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { pushLayer } from '../lib/backstack'

interface Props { percent: number | null; done?: boolean; problem?: boolean; onInstall?: () => void; onLater?: () => void }

/** Covers the whole app while an update downloads, then stays until the person installs or puts it off. */
export function DownloadScreen({ percent, done = false, problem = false, onInstall, onLater }: Props) {
  // Back is swallowed while downloading (each press uses up the layer, so a fresh one is pushed). When done, Back means Later.
  const [backs, setBacks] = useState(0)
  useEffect(() => pushLayer(() => (done ? onLater?.() : setBacks((n) => n + 1))), [backs, done, onLater])
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    return () => root?.removeAttribute('inert')
  }, [])
  return createPortal(
    <div role="alertdialog" aria-modal="true" aria-label={done ? 'Download complete' : 'Downloading Telos'} className="download-screen">
      <div className={done ? 'download-spin done' : 'download-spin'}>
        <i aria-hidden="true" />
        {done ? <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 25l10 10 19-21" pathLength="1" /></svg> : <img src="/favicon.svg" alt="" />}
      </div>
      <p className="serif text-[28px] leading-9">{done ? 'Download complete' : 'Downloading Telos'}</p>
      {done ? (
        <>
          <ol className="download-steps">
            <li>Tap <b>Install now</b>. Choose Package installer if asked.</li>
            <li>If Android blocks it, turn on <b>Allow from this source</b>, then come back.</li>
            <li>Tap <b>Install</b>, then <b>Open</b>.</li>
          </ol>
          {problem && <p role="alert" className="text-sm">The installer didn’t open. Try again.</p>}
          <button type="button" className="download-go" onClick={onInstall}>Install now</button>
          <button type="button" className="min-h-11 px-6 font-semibold opacity-90" onClick={onLater}>Later</button>
        </>
      ) : (
        <>
          {percent !== null && <p className="serif text-[44px] leading-none tabular-nums">{percent}%</p>}
          <div role="progressbar" aria-label="Download progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined} className="download-bar">
            <span style={{ transform: `scaleX(${(percent ?? 0) / 100})` }} />
          </div>
          <p className="max-w-[30ch] text-sm leading-6 opacity-90">Keep Telos open. Installing comes next.</p>
        </>
      )}
    </div>,
    document.body,
  )
}
