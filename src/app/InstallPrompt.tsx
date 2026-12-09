import { useEffect, useRef, useState } from 'react'
import { GoalLine } from '../components/GoalLine'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { haptic } from '../lib/haptics'
import { dismissInstall, installMode, iosKind, promptInstall, useInstallMode } from '../lib/install'
import { canAskNotifications, currentNotifyInput, markNotifyAsked, reminderToast, turnOnReminders } from '../lib/notifyAsk'
import type { Settings } from '../domain/types'
import type { Store } from '../state/store'
import { IosGuide } from './IosGuide'

/** How long to wait for the browser to report the finished install before saying it is on its way. */
export const INSTALL_CONFIRM_MS = 15_000

type Stage =
  | 'ask'          // the offer, with Install and Not now
  | 'waiting'      // the browser's own confirmation box is open
  | 'installing'   // accepted; waiting for the browser to finish adding Telos
  | 'done'         // the browser reported the install (the appinstalled event)
  | 'pending'      // accepted, but no report yet: honest about it
  | 'unavailable'  // the offer was already used up; point to the browser menu

const primary = 'h-14 w-full rounded-control bg-ink font-semibold text-on-ink'
const quiet = 'h-12 w-full rounded-control font-semibold text-muted'

/** A calm ring while the browser works. With reduced motion it stays still, and the words carry the state. */
function Loader() {
  return (
    <svg data-testid="install-loading" aria-hidden="true" viewBox="0 0 48 48" className="size-12 motion-safe:animate-spin" style={{ animationDuration: '1.4s' }}>
      <circle cx="24" cy="24" r="19" fill="none" strokeWidth="3" stroke="color-mix(in srgb, var(--ink) 9%, transparent)" />
      <circle cx="24" cy="24" r="19" fill="none" strokeWidth="3" strokeLinecap="round" stroke="var(--accent)" strokeDasharray="30 90" />
    </svg>
  )
}

/**
 * The install offer that appears after a completion, and the whole Android flow around the browser's own dialog:
 * the offer, a loader while that dialog is open and while the install finishes, then a success state when the
 * browser reports it. Declining starts the 30-day pause. The Install row on You is always there.
 * The browser's confirmation box cannot be skipped; the polish is around it.
 * On iPhone and iPad there is no install dialog, so the same sheet shows the Add to Home Screen guide instead.
 * After a successful install it offers to turn on reminders, once, when a store is given.
 */
export function InstallPrompt({ open, onClose, reward = 'balanced', haptics = true, store }: { open: boolean; onClose: () => void; reward?: Settings['reward']; haptics?: boolean; store?: Store }) {
  const [stage, setStage] = useState<Stage>('ask')
  const mode = useInstallMode()
  const live = useRef<HTMLDivElement>(null)
  const toast = useToast()
  const ios = mode === 'ios'
  /** Whether the reminders ask follows a successful install. Decided when the sheet opens, so it cannot change mid-flow. */
  const [askable, setAskable] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setStage('ask'); setBusy(false)
    setAskable(!!store && canAskNotifications(currentNotifyInput(store.getSnapshot().data.settings.remindersOn)))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // The reminders ask is made once: showing it uses it up.
  useEffect(() => { if (stage === 'done' && askable) markNotifyAsked() }, [stage, askable])

  // The browser says the install finished.
  useEffect(() => {
    if (open && mode === 'installed' && (stage === 'waiting' || stage === 'installing' || stage === 'pending')) { setStage('done'); haptic(haptics, 'success') }
  }, [open, mode, stage, haptics])

  // No report in a reasonable time: say so plainly instead of claiming success.
  useEffect(() => {
    if (stage !== 'installing') return
    const t = setTimeout(() => setStage((s) => (s === 'installing' ? 'pending' : s)), INSTALL_CONFIRM_MS)
    return () => clearTimeout(t)
  }, [stage])

  // Keep keyboard and screen-reader position steady when the buttons change.
  useEffect(() => { if (open && stage !== 'ask') live.current?.focus() }, [open, stage])

  const later = () => { dismissInstall(); onClose() }
  const install = () => {
    setStage('waiting')
    void promptInstall().then((r) => {
      if (r === 'dismissed') { dismissInstall(); onClose(); return }
      if (r === 'unavailable') { setStage('unavailable'); return }
      setStage((s) => (installMode() === 'installed' ? 'done' : s === 'waiting' ? 'installing' : s))
    })
  }
  const turnOn = async () => {
    if (!store) return
    setBusy(true)
    const p = await turnOnReminders(store)
    toast({ message: reminderToast(p) })
    onClose()
  }
  // Back, Escape or a drag only counts as "Not now" on the offer itself.
  const closeSheet = () => { if (stage === 'ask') later(); else onClose() }

  const footer =
    stage === 'ask' && ios ? <button type="button" onClick={later} className={primary}>Got it</button>
    : stage === 'ask' ? <div className="grid gap-2"><button type="button" onClick={install} className={primary}>Install</button><button type="button" onClick={later} className={quiet}>Not now</button></div>
    : stage === 'waiting' ? undefined
    : stage === 'done' && askable ? <div className="grid gap-2"><button type="button" disabled={busy} onClick={() => { void turnOn() }} className={`${primary} disabled:opacity-40`}>Turn on reminders</button><button type="button" onClick={onClose} className={quiet}>Not now</button></div>
    : <button type="button" onClick={onClose} className={stage === 'done' ? primary : quiet}>{stage === 'done' ? 'Done' : 'Close'}</button>

  return (
    <Sheet open={open} onClose={closeSheet} title="Install Telos" size="auto" footer={footer}>
      <div data-testid="install-prompt" data-stage={stage} className="px-5 pb-4 pt-1">
        {stage === 'ask' && ios && (
          <>
            <p className="serif mb-4 text-[26px] leading-[30px]">Add Telos to your Home Screen</p>
            <IosGuide kind={iosKind() ?? 'safari'} />
          </>
        )}
        {stage === 'ask' && !ios && (
          <>
            <p className="serif text-[26px] leading-[30px]">Keep your streak one tap away</p>
            <p className="mt-2 text-[15px] leading-6 text-muted">Open Telos from your Home Screen, even with no network.</p>
          </>
        )}
        {(stage === 'waiting' || stage === 'installing') && (
          <div ref={live} tabIndex={-1} role="status" aria-live="polite" className="flex flex-col items-center py-4 text-center outline-none">
            <Loader />
            <p className="serif mt-4 text-[22px] leading-[26px]">{stage === 'waiting' ? 'Confirm to continue' : 'Adding Telos to your phone'}</p>
            <p className="mt-2 text-[15px] leading-6 text-muted">{stage === 'waiting' ? 'Your browser is asking for a quick confirmation.' : 'This takes a moment. You can keep using Telos.'}</p>
          </div>
        )}
        {stage === 'done' && (
          <div ref={live} tabIndex={-1} role="status" aria-live="polite" className="outline-none">
            <p className="serif text-[26px] leading-[30px]">Find Telos on your home screen</p>
            <p className="mt-2 text-[15px] leading-6 text-muted">It opens full screen and works with no network.</p>
            <GoalLine value={1} complete sweep={reward !== 'quiet'} thick className="mt-5" label="Telos installed" />
            {askable && (
              <div data-testid="install-notify" className="mt-6">
                <p className="font-semibold">Want a nudge each day?</p>
                <p className="mt-1 text-[15px] leading-6 text-muted">Turn on reminders for a daily summary and a weekly recap, plus a nudge at the time you pick for each habit.</p>
              </div>
            )}
          </div>
        )}
        {stage === 'pending' && (
          <div ref={live} tabIndex={-1} role="status" aria-live="polite" className="outline-none">
            <p className="serif text-[24px] leading-[28px]">Telos is on its way</p>
            <p className="mt-2 text-[15px] leading-6 text-muted">Look for it on your home screen in a moment. If it does not appear, use Install on You.</p>
          </div>
        )}
        {stage === 'unavailable' && (
          <div ref={live} tabIndex={-1} role="status" aria-live="polite" className="outline-none">
            <p className="serif text-[24px] leading-[28px]">Install from your browser menu</p>
            <p className="mt-2 text-[15px] leading-6 text-muted">The one-tap offer has already been used. Open your browser’s menu and choose Install app. You can also use Install on You.</p>
          </div>
        )}
      </div>
    </Sheet>
  )
}
