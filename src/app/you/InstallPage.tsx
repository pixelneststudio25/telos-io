import { useState } from 'react'
import { promptInstall, useInstallMode } from '../../lib/install'

const primary = 'h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40'

/** Opens from the Install app row on You, which stays there whether or not the card was dismissed. */
export function InstallPage() {
  const mode = useInstallMode()
  const [note, setNote] = useState('')
  if (mode === 'installed') return <p data-testid="install-state" className="px-1 pb-8 text-[15px] leading-6">Telos is installed. Open it from your Home Screen or app list, even with no network.</p>
  return (
    <div className="pb-8">
      {mode === 'prompt' && (
        <>
          <p className="px-1 text-[15px] leading-6">Open Telos from your Home Screen, even with no network.</p>
          <div className="mt-5"><button type="button" onClick={() => { void promptInstall().then((r) => setNote(r === 'accepted' ? 'Installing…' : r === 'dismissed' ? 'Cancelled. You can try again from the browser menu.' : 'Use your browser’s menu: Install app.')) }} className={primary}>Install Telos</button></div>
        </>
      )}
      {mode === 'ios' && (
        <ol data-testid="install-ios" className="list-decimal space-y-2 px-6 text-[15px] leading-6">
          <li>Open Telos in Safari.</li>
          <li>Tap Share, then Add to Home Screen.</li>
          <li>Open Telos from the new icon. Reminders need this, and Safari won’t clear your habits.</li>
        </ol>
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
