import { BusyLabel } from '../components/Busy'
import { useEffect, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { reminderToast, turnOnReminders } from '../lib/notifyAsk'
import type { Store } from '../state/store'

/**
 * Asked once, the first time a habit is completed in the installed app. It is a tap, never a surprise browser box:
 * on iPhone the browser only allows the question after a tap. Not now means it is not asked again; the Reminders page stays.
 */
export function NotifyAsk({ open, onClose, store }: { open: boolean; onClose: () => void; store: Store }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setBusy(false) }, [open])
  const turnOn = async () => {
    setBusy(true)
    const p = await turnOnReminders(store)
    toast({ message: reminderToast(p) })
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Turn on reminders" size="auto"
      footer={<div className="grid gap-2">
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => { void turnOn() }} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40"><BusyLabel busy={busy} working="Turning on…">Turn on reminders</BusyLabel></button>
        <button type="button" onClick={onClose} className="h-12 w-full rounded-control font-semibold text-muted">Not now</button>
      </div>}>
      <div data-testid="notify-ask" className="pb-4 pt-1">
        <p className="serif text-[26px] leading-[30px]">Never lose a day</p>
        <p className="mt-2 text-[15px] leading-6 text-muted">You can change any of this later in You, then Reminders.</p>
        <ul className="mt-4 grid gap-3">
          {[['At your time', 'A nudge for each habit you choose.'], ['Once a day', 'What is still open.'], ['Once a week', 'A short recap.']].map(([when, what]) => (
            <li key={when} className="border-l-2 border-[var(--gold)] pl-3"><span className="block text-[15px] font-semibold">{when}</span><span className="block text-sm leading-5 text-muted">{what}</span></li>
          ))}
        </ul>
      </div>
    </Sheet>
  )
}
