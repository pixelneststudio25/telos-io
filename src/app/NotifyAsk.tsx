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
        <button type="button" disabled={busy} onClick={() => { void turnOn() }} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40">Turn on reminders</button>
        <button type="button" onClick={onClose} className="h-12 w-full rounded-control font-semibold text-muted">Not now</button>
      </div>}>
      <div data-testid="notify-ask" className="px-5 pb-4 pt-1">
        <p className="serif text-[26px] leading-[30px]">Never lose a day</p>
        <p className="mt-2 text-[15px] leading-6 text-muted">Get a daily summary and a weekly recap, plus a nudge at the time you pick for each habit. You can change this any time in You, then Reminders.</p>
      </div>
    </Sheet>
  )
}
