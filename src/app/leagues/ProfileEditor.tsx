import { useRef, useState } from 'react'
import { BusyLabel, useBusy } from '../../components/Busy'
import { ConfirmSheet } from '../../components/settings'
import { useToast } from '../../components/Toast'
import * as profile from '../../lib/profile'

export function Avatar({ name, src, size = 'size-10' }: { name: string; src?: string | null; size?: string }) {
  const [broken, setBroken] = useState('')
  return src && broken !== src
    ? <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(src)} className={`${size} shrink-0 rounded-full object-cover`} />
    : <span aria-hidden="true" className={`${size} serif grid shrink-0 place-items-center rounded-full text-[var(--on-gold)]`} style={{ background: 'linear-gradient(135deg, var(--gold-from), var(--gold-to))' }}>{name.slice(0, 1).toUpperCase()}</span>
}

type Mine = Awaited<ReturnType<typeof profile.myProfile>>

/** Picture and @handle. The handle is needed before making or joining a league; the picture is optional. */
export function ProfileEditor({ name, mine, onSaved }: { name: string; mine: Mine; onSaved: () => Promise<void> }) {
  const [handle, setHandle] = useState(mine?.handle ?? profile.suggestHandle(name))
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  const [saving, runSave] = useBusy()
  const [sending, runSend] = useBusy()
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)

  const save = () => runSave(async () => {
    setError('')
    try { await profile.setHandle(handle); await onSaved(); toast({ message: 'Profile saved' }) }
    catch (e) {
      const why = (e as { message?: string }).message ?? ''
      setError(why.includes('taken') ? 'That handle is taken.' : why.includes('too soon') ? 'You can change your handle once every 30 days.' : 'Couldn’t save. Check your connection and try again.')
    }
  })
  const photo = (action: () => Promise<void>, done: string) => runSend(async () => {
    try { await action(); await onSaved(); toast({ message: done }) } catch { toast({ message: 'Couldn’t update your picture. Try again.' }) }
    setRemoving(false)
  })

  return (
    <div className="grid justify-items-center gap-3 rounded-card bg-surface p-5">
      <Avatar name={name} src={mine?.photo} size="size-24 text-3xl" />
      {mine ? <div className="flex gap-2">
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void photo(() => profile.uploadPhoto(f), 'Picture updated') }} />
        <button type="button" disabled={sending} onClick={() => file.current?.click()} className="h-12 px-4 btn btn-secondary"><BusyLabel busy={sending} working="Saving…">{mine.photo ? 'Change picture' : 'Add picture'}</BusyLabel></button>
        {mine.photo && <button type="button" disabled={sending} onClick={() => setRemoving(true)} className="min-h-12 px-2 text-sm font-semibold text-danger">Remove</button>}
      </div> : <p className="text-center text-xs text-muted">Save your handle first, then you can add a picture.</p>}
      <label className="grid w-full gap-1 text-[13px] font-semibold text-muted">Handle
        <span className="flex h-12 items-center rounded-control border border-[color-mix(in_srgb,currentColor_30%,transparent)] px-3 text-base text-ink">@<input className="min-w-0 flex-1 bg-transparent" autoCapitalize="none" autoComplete="off" value={handle} onChange={(e) => { setHandle(profile.cleanHandle(e.target.value)); setError('') }} /></span>
      </label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <p className="text-center text-xs text-muted">3 to 20 letters, numbers or underscores. League members see your name, handle and picture.</p>
      <button type="button" disabled={saving || !profile.validHandle(handle) || handle === mine?.handle} onClick={() => void save()} className="h-12 w-full btn btn-primary"><BusyLabel busy={saving} working="Saving…">Save handle</BusyLabel></button>
      <ConfirmSheet open={removing} onClose={() => setRemoving(false)} title="Remove your picture?" body="Friends will see your Google photo or your initial instead." confirmLabel="Remove picture" danger busy={sending} onConfirm={() => void photo(profile.removePhoto, 'Picture removed')} />
    </div>
  )
}
