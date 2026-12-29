import { useEffect, useState } from 'react'
import { isNative } from '../lib/native'
import { checkForUpdate, type Release } from '../lib/update'

const DISMISSED = 'telos.update.dismissed'

/** Android app only: the web app updates itself. "Later" hides this build, not the next one. */
export function UpdateNotice() {
  const [release, setRelease] = useState<Release | null>(null)
  useEffect(() => {
    if (!isNative()) return
    let live = true
    void checkForUpdate().then((r) => {
      let skipped = 0
      try { skipped = Number(localStorage.getItem(DISMISSED)) } catch { /* storage unavailable */ }
      if (live && r && r.build > skipped) setRelease(r)
    })
    return () => { live = false }
  }, [])
  if (!release) return null
  const later = () => { try { localStorage.setItem(DISMISSED, String(release.build)) } catch { /* storage unavailable */ } setRelease(null) }
  return (
    <div role="region" aria-label="Update available" className="fixed inset-x-4 z-40 mx-auto max-w-[440px] rounded-[18px] bg-surface p-4 shadow-[0_18px_40px_-16px_rgb(15_27_51/0.5)] ring-1 ring-[var(--line)] bottom-[calc(var(--bottom-space)+12px)]">
      <p className="serif text-[20px] leading-6">Update available</p>
      <p className="mt-1 text-sm text-muted">Download it and install over this one. Your data stays.</p>
      <div className="mt-3 flex gap-2">
        <a href={release.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary grid min-h-11 flex-1 place-items-center">Download</a>
        <button type="button" onClick={later} className="min-h-11 px-4 font-semibold text-muted">Later</button>
      </div>
    </div>
  )
}
