import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useCallback, useEffect, useState } from 'react'
import { isNative } from '../lib/native'
import { checkForUpdate, type Release } from '../lib/update'
import { DownloadScreen } from './DownloadScreen'

const Updater = registerPlugin<{
  download: (o: { url: string }) => Promise<void>
  openInstaller: () => Promise<void>
  addListener: (event: 'progress', fn: (e: { percent: number }) => void) => Promise<PluginListenerHandle>
}>('Updater')
const DISMISSED = 'telos.update.dismissed'

/** Android app only: the web app updates itself. "Later" hides this build, not the next one. */
export function UpdateNotice() {
  const [release, setRelease] = useState<Release | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'ready' | 'failed'>('idle')
  const [problem, setProblem] = useState(false)
  const [percent, setPercent] = useState<number | null>(null)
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
  const close = useCallback(() => setState('idle'), [])
  if (!release) return null
  const later = () => { try { localStorage.setItem(DISMISSED, String(release.build)) } catch { /* storage unavailable */ } setRelease(null) }
  const update = async () => {
    setPercent(null)
    setState('busy')
    let listener: PluginListenerHandle | undefined
    try {
      listener = await Updater.addListener('progress', (e) => setPercent(e.percent))
      await Updater.download({ url: release.url })
      setProblem(false)
      setState('ready')
    } catch {
      setState('failed')
    } finally {
      void listener?.remove()
    }
  }
  const install = () => { setProblem(false); Updater.openInstaller().catch(() => setProblem(true)) }
  return (
    <>
    {(state === 'busy' || state === 'ready') && <DownloadScreen percent={percent} done={state === 'ready'} problem={problem} onInstall={install} onLater={close} />}
    <div role="region" aria-label="Update available" className="fixed inset-x-4 z-40 mx-auto max-w-[440px] rounded-[18px] bg-surface p-4 shadow-[0_18px_40px_-16px_rgb(15_27_51/0.5)] ring-1 ring-[var(--line)] bottom-[calc(var(--bottom-space)+12px)]">
      <p className="serif text-[20px] leading-6">Update available</p>
      <p className="mt-1 text-sm text-muted">{state === 'failed' ? 'That didn’t download. Check your connection and try again.' : 'Telos downloads it, then Android asks you to install. Your data stays.'}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => void update()} disabled={state === 'busy'} className="btn btn-primary min-h-11 flex-1">{state === 'busy' ? 'Downloading…' : 'Update now'}</button>
        <button type="button" onClick={later} className="min-h-11 px-4 font-semibold text-muted">Later</button>
      </div>
    </div>
    </>
  )
}
