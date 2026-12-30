import { BusyLabel, useBusy } from '../../components/Busy'
import { useState } from 'react'
import { iosKind, promptInstall, useInstallMode } from '../../lib/install'
import { IosGuide } from '../IosGuide'

const primary = 'h-14 w-full btn btn-primary'

/** Opens from the Install app row on You, which stays there whether or not the card was dismissed. */
export function InstallPage() {
  const mode = useInstallMode()
  const [note, setNote] = useState('')
  const [installing, run] = useBusy()
  if (mode === 'installed') return <p data-testid="install-state" className="px-1 pb-8 text-[15px] leading-6">Telos is installed. Open it from your Home Screen or app list, even with no network.</p>
  return (
    <div className="pb-8">
      {mode === 'prompt' && (
        <>
          <p className="px-1 text-[15px] leading-6">Open Telos from your Home Screen, even with no network.</p>
          <div className="mt-5"><button type="button" disabled={installing} aria-busy={installing} onClick={() => void run(() => promptInstall().then((r) => setNote(r === 'accepted' ? 'Installing…' : r === 'dismissed' ? 'Cancelled. You can try again from the browser menu.' : 'Use your browser’s menu: Install app.')))} className={primary}><BusyLabel busy={installing} working="Opening…">Install Telos</BusyLabel></button></div>
        </>
      )}
      {mode === 'ios' && (
        <div data-testid="install-ios"><IosGuide kind={iosKind() ?? 'safari'} /></div>
      )}
      {mode === 'none' && (
        <div data-testid="install-manual" className="space-y-2 px-1 text-[15px] leading-6">
          <p>This browser didn’t offer a one-tap install. Look in its menu for Install app, or Add to Home Screen.</p>
          <p className="text-sm text-muted">Chrome and Edge show Install in the menu or the address bar. On Android, Firefox has Install in its menu.</p>
        </div>
      )}
      <p role="status" aria-live="polite" className="mt-3 min-h-6 px-1 text-sm text-muted">{note}</p>
    </div>
  )
}
