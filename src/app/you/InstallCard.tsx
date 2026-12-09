import { useState } from 'react'
import { dismissInstall, installDismissed, iosKind, promptInstall, useInstallMode } from '../../lib/install'

/** On You, until Telos is installed or the person says "Not now". Android gets a button; iPhone gets the two taps it needs. */
export function InstallCard() {
  const mode = useInstallMode()
  const [hidden, setHidden] = useState(() => installDismissed())
  if (hidden || (mode !== 'prompt' && mode !== 'ios')) return null
  const later = () => { dismissInstall(); setHidden(true) }
  return (
    <section data-testid="install-card" className="mt-6 rounded-card bg-surface p-5">
      <p className="font-semibold">Install Telos</p>
      {mode === 'prompt'
        ? <p className="mt-1 text-sm leading-5 text-muted">Open it from your Home Screen, even with no network.</p>
        : <p className="mt-1 text-sm leading-5 text-muted">{iosKind() === 'safari' ? 'Tap Share, then Add to Home Screen.' : 'Open Telos in Safari, then tap Share and Add to Home Screen.'} Reminders need it, and Safari won’t clear your habits.</p>}
      {mode === 'prompt' && <button type="button" onClick={() => { void promptInstall().then((r) => { if (r === 'dismissed') later() }) }} className="mt-3 h-12 w-full rounded-control bg-ink font-semibold text-on-ink">Install</button>}
      <button type="button" onClick={later} className="mt-2 h-12 w-full rounded-control font-semibold text-muted">Not now</button>
    </section>
  )
}
