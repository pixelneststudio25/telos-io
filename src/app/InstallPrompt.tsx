import { useEffect, useRef, useState } from 'react'
import { GoalLine } from '../components/GoalLine'
import { Sheet } from '../components/Sheet'
import { haptic } from '../lib/haptics'
import { dismissInstall, installMode, promptInstall, useInstallMode } from '../lib/install'
import type { Settings } from '../domain/types'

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
 */
export function InstallPrompt({ open, onClose, reward = 'balanced', haptics = true }: { open: boolean; onClose: () => void; reward?: Settings['reward']; haptics?: boolean }) {
  const [stage, setStage] = useState<Stage>('ask')
  const mode = useInstallMode()
  const live = useRef<HTMLDivElement>(null)

  useEffect(() => { if (open) setStage('ask') }, [open])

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
  // Back, Escape or a drag only counts as "Not now" on the offer itself.
  const closeSheet = () => { if (stage === 'ask') later(); else onClose() }

  const footer =
    stage === 'ask' ? <div className="grid gap-2"><button type="button" onClick={install} className={primary}>Install</button><button type="button" onClick={later} className={quiet}>Not now</button></div>
    : stage === 'waiting' ? undefined
    : <button type="button" onClick={onClose} className={stage === 'done' ? primary : quiet}>{stage === 'done' ? 'Done' : 'Close'}</button>

  return (
    <Sheet open={open} onClose={closeSheet} title="Install Telos" size="auto" footer={footer}>
      <div data-testid="install-prompt" data-stage={stage} className="px-5 pb-4 pt-1">
        {stage === 'ask' && (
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
