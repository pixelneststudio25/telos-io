import { BusyLabel, useBusy } from '../../components/Busy'
import { useCallback, useEffect, useState } from 'react'
import { SettingsGroup, SettingsRow } from '../../components/settings'
import { batterySteps, Power } from '../../lib/power'

/** Android app only: the battery settings that decide whether a reminder arrives on time. */
export function ReliableReminders() {
  const [status, setStatus] = useState<{ unrestricted: boolean; maker: string } | null>(null)
  const [note, setNote] = useState('')
  const [testing, runTest] = useBusy()
  const load = useCallback(() => { void Power.status().then(setStatus).catch(() => {}) }, [])
  useEffect(() => {
    load()
    document.addEventListener('visibilitychange', load)
    return () => document.removeEventListener('visibilitychange', load)
  }, [load])

  const test = async () => {
    const ok = await (await import('../../lib/nativeReminders')).sendNativeTest(60_000)
    setNote(ok ? 'Now close Telos and lock your phone. The test should arrive in about a minute.' : 'Allow notifications first.')
  }

  return (
    <SettingsGroup title="Arrive on time" footer="Some phones stop apps in the background to save battery. These steps let reminders through.">
      <SettingsRow label="Battery use" value={status ? (status.unrestricted ? 'Unrestricted' : 'May be limited') : '…'} />
      <div className="px-4 py-3">
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-muted">
          {batterySteps(status?.maker ?? '').map((s) => <li key={s}>{s}</li>)}
        </ol>
        <button type="button" onClick={() => void Power.openAppSettings().catch(() => setNote('Open Settings, then Apps, then Telos.'))} className="mt-4 h-12 w-full btn btn-primary">Open Telos settings</button>
        <button type="button" disabled={testing} aria-busy={testing} onClick={() => void runTest(test)} className="mt-2 h-12 w-full rounded-control font-semibold"><BusyLabel busy={testing} working="Scheduling…">Test with the app closed</BusyLabel></button>
        <p role="status" className="text-sm leading-6 text-muted">{note}</p>
      </div>
    </SettingsGroup>
  )
}
