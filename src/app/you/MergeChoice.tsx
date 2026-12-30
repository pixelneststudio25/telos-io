import { BusyLabel, useBusy } from '../../components/Busy'
import { useState } from 'react'
import { downloadText } from '../../lib/download'
import { chooseMerge, useSyncStatus, type Conflict, type MergeChoice as Choice } from '../../lib/syncStatus'
import { serializeBackup } from '../../state/backup'
import type { Data } from '../../domain/types'
import { backupFileName } from './dataActions'

const OPTIONS: { id: Choice; title: string; body: string; action: string }[] = [
  { id: 'combine', title: 'Combine both', body: 'Keeps everything from this phone and your account.', action: 'Back up and combine' },
  { id: 'account', title: 'Use my account’s data', body: 'This phone’s habits and history are replaced.', action: 'Back up and replace this phone' },
  { id: 'phone', title: 'Use this phone’s data', body: 'Your account’s habits and history are replaced on every device.', action: 'Back up and replace my account' },
]
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Shown once, when the phone and the account both already hold data. The side at risk is saved to a file first. */
export function MergeChoice({ conflict, phoneData }: { conflict: Conflict; phoneData: () => Data }) {
  const [choice, setChoice] = useState<Choice>('combine')
  const [problem, setProblem] = useState('')
  const syncing = useSyncStatus() === 'syncing'
  const [saving, run] = useBusy()
  const busy = saving || syncing

  const go = async () => {
    setProblem('')
    try {
      const atRisk = choice === 'phone' ? conflict.accountData : phoneData()
      const name = backupFileName().replace('telos-backup', choice === 'phone' ? 'telos-account-backup' : 'telos-phone-backup')
      await downloadText(name, serializeBackup(atRisk), 'application/json')
    } catch {
      setProblem('Couldn’t save the backup file, so nothing was changed.')
      return
    }
    chooseMerge(choice)
  }

  return (
    <section className="mt-4">
      <dl className="grid grid-cols-2 gap-3">
        {([['This phone', conflict.phone], ['Your account', conflict.account]] as const).map(([label, side]) => (
          <div key={label} className="rounded-card bg-surface p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-semibold">{plural(side.habits, 'habit')}</dd>
            <dd className="text-sm text-muted">{plural(side.days, 'day')} of history</dd>
          </div>
        ))}
      </dl>
      <fieldset className="mt-4 space-y-2">
        <legend className="sr-only">What to keep</legend>
        {OPTIONS.map((o) => (
          <label key={o.id} className={`flex min-h-14 gap-3 rounded-control p-4 ${choice === o.id ? 'bg-tint' : 'bg-surface'}`}>
            <input type="radio" name="merge" className="mt-1" checked={choice === o.id} onChange={() => setChoice(o.id)} />
            <span><span className="block font-semibold">{o.title}</span><span className="block text-sm leading-5 text-muted">{o.body}</span></span>
          </label>
        ))}
      </fieldset>
      {choice === 'combine' && conflict.matches.length > 0 && (
        <p className="mt-3 px-1 text-sm leading-5">These names are on both sides and will appear twice: {conflict.matches.join(', ')}. You can archive or delete the extra one afterwards.</p>
      )}
      {problem && <p role="alert" className="mt-3 px-1 text-sm text-danger">{problem}</p>}
      <button type="button" disabled={busy} aria-busy={busy} onClick={() => void run(go)} className="mt-4 min-h-14 w-full btn btn-primary"><BusyLabel busy={busy} working="Working…">{OPTIONS.find((o) => o.id === choice)!.action}</BusyLabel></button>
    </section>
  )
}
