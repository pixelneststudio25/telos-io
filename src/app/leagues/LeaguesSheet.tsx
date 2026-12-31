import { useCallback, useEffect, useState } from 'react'
import { BusyLabel, useBusy } from '../../components/Busy'
import { GoogleButton } from '../../components/GoogleButton'
import { Sheet } from '../../components/Sheet'
import { useAccount } from '../../lib/account'
import { clearInvite, inviteLink, isCode, readInvite } from '../../lib/invite'
import * as api from '../../lib/leagues'

const field = 'h-12 w-full rounded-control border border-[color-mix(in_srgb,currentColor_20%,transparent)] bg-transparent px-3'
const primary = 'h-14 w-full btn btn-primary'
const quiet = 'h-12 w-full btn btn-secondary'
const PRIVACY = 'Members see your name, photo, weekly totals and streak. Never your habit names.'
const CLOSED = { ended: 'This league has ended.', closed: 'This league is past halfway, so it isn’t taking new members.', full: 'This league is full.' }
const FAILED = 'That didn’t work. Check your connection and try again.'

export function LeaguesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const account = useAccount()
  const [view, setView] = useState<'list' | 'create' | 'join' | 'league'>(() => (readInvite() ? 'join' : 'list'))
  const [leagues, setLeagues] = useState<api.League[] | null>(null)
  const [current, setCurrent] = useState<api.League | null>(null)
  const [people, setPeople] = useState<api.Member[]>([])
  const [uid, setUid] = useState('')
  const [code, setCode] = useState(() => readInvite() ?? '')
  const [found, setFound] = useState<api.Preview | null>(null)
  const [form, setForm] = useState({ name: '', weeks: 2, minActive: 4, startsOn: api.localDay() })
  const [confirm, setConfirm] = useState('')
  const [note, setNote] = useState('')
  const [busy, run] = useBusy()

  const attempt = (action: () => Promise<unknown>) => void run(async () => {
    setNote('')
    try { await action() } catch { setNote(FAILED) }
  })
  const load = useCallback(async () => {
    try { setUid(await api.myId()); setLeagues(await api.myLeagues()) } catch { setLeagues([]); setNote(FAILED) }
  }, [])
  useEffect(() => { if (account) void load() }, [account, load])

  const look = async (invite: string) => {
    const p = await api.preview(invite)
    setFound(p)
    if (!p) { setNote('No league has that code. Ask for a new link.'); clearInvite() }
  }
  // An invite link opens straight on its preview.
  useEffect(() => { if (account && view === 'join' && readInvite()) void look(code).catch(() => setNote(FAILED)) }, [account]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (next: typeof view) => { setView(next); setNote(''); setConfirm('') }
  const show = (l: api.League) => { setCurrent(l); setPeople([]); go('league'); void api.members(l.id).then(setPeople).catch(() => setNote(FAILED)) }
  const done = async () => { clearInvite(); setFound(null); setCode(''); await load(); go('list') }
  const share = async (l: api.League) => {
    const url = inviteLink(l.code)
    try {
      if (navigator.share) await navigator.share({ title: l.name, text: `Join my Telos league “${l.name}”`, url })
      else { await navigator.clipboard.writeText(url); setNote('Link copied') }
    } catch { setNote(`Share this link: ${url}`) }
  }
  const owner = !!current && current.owner_id === uid

  return (
    <Sheet open={open} onClose={() => { clearInvite(); onClose() }} title="Friend leagues" size="auto">
      <div className="grid gap-3 pb-4">
        {!account ? <>
          <p className="text-muted">Sign in to {code ? 'see your invite' : 'create or join a league'}.</p>
          <GoogleButton from="account" onProblem={setNote} />
        </> : view === 'list' ? <>
          {leagues === null && <p className="text-muted">Loading…</p>}
          {leagues?.length === 0 && <p className="text-muted">No leagues yet. Start one with your friends.</p>}
          {leagues?.map((l) => <button key={l.id} type="button" className={quiet} onClick={() => show(l)}>{l.name}</button>)}
          <button type="button" className={primary} onClick={() => go('create')}>Create a league</button>
          <button type="button" className={quiet} onClick={() => go('join')}>Join with a code</button>
        </> : view === 'create' ? <>
          <label className="grid gap-1 text-sm">League name<input className={field} maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="grid gap-1 text-sm">Length<select className={field} value={form.weeks} onChange={(e) => setForm({ ...form, weeks: +e.target.value })}><option value={1}>1 week</option><option value={2}>2 weeks</option><option value={4}>1 month</option></select></label>
          <label className="grid gap-1 text-sm">Minimum active days each week<select className={field} value={form.minActive} onChange={(e) => setForm({ ...form, minActive: +e.target.value })}>{[3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} days</option>)}</select></label>
          <label className="grid gap-1 text-sm">Starts<input type="date" className={field} min={api.localDay()} max={api.localDay(new Date(Date.now() + 14 * 864e5))} value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} /></label>
          <p className="text-xs text-muted">Each scheduled day counts at least 10 habits. {PRIVACY}</p>
          <button type="button" className={primary} disabled={busy || !form.name.trim() || !form.startsOn} onClick={() => attempt(async () => { await api.createLeague({ ...form, displayName: account.name }); await done() })}><BusyLabel busy={busy} working="Creating…">Create league</BusyLabel></button>
          <button type="button" className={quiet} onClick={() => go('list')}>Back</button>
        </> : view === 'join' ? <>
          <label className="grid gap-1 text-sm">Invite code<input className={field} maxLength={8} autoCapitalize="characters" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setFound(null) }} /></label>
          {found ? <>
            <p className="serif text-2xl">{found.name}</p>
            <p className="text-sm text-muted">{found.weeks === 4 ? '1 month' : `${found.weeks} week${found.weeks > 1 ? 's' : ''}`} · starts {found.starts_on} · {found.min_active} active days a week · {found.members} of 10 members</p>
            {found.status === 'open' ? <>
              <p className="text-xs text-muted">Each scheduled day counts at least 10 habits. {PRIVACY}</p>
              <button type="button" className={primary} disabled={busy} onClick={() => attempt(async () => { await api.join(code, account.name); await done() })}><BusyLabel busy={busy} working="Joining…">Join league</BusyLabel></button>
            </> : <p>{found.status === 'member' ? 'You’re already in this league.' : CLOSED[found.status]}</p>}
          </> : <button type="button" className={primary} disabled={busy || !isCode(code)} onClick={() => attempt(() => look(code))}><BusyLabel busy={busy} working="Looking…">Find league</BusyLabel></button>}
          <button type="button" className={quiet} onClick={() => void done()}>Back</button>
        </> : current && <>
          <p className="serif text-2xl">{current.name}</p>
          <p className="text-sm text-muted">Starts {current.starts_on} · {current.min_active} active days a week{current.ended_on ? ' · ended' : ''}. Standings arrive in the next update.</p>
          <p className="text-sm">Invite code <strong className="tracking-widest">{current.code}</strong></p>
          <button type="button" className={primary} onClick={() => void share(current)}>Share invite link</button>
          <ul className="grid gap-1">{people.map((m) => <li key={m.user_id} className="flex min-h-12 items-center justify-between gap-2">
            <span className="truncate">{m.display_name}{m.user_id === uid ? ' (you)' : ''}</span>
            {owner && m.user_id !== uid && <button type="button" disabled={busy} className="min-h-12 px-2 text-sm text-muted" onClick={() => confirm !== m.user_id ? setConfirm(m.user_id) : attempt(async () => {
              await api.removeMember(current.id, m.user_id)
              setPeople((all) => all.filter((p) => p.user_id !== m.user_id)); setConfirm('')
              const code = await api.newCode(current.id); setCurrent({ ...current, code }); setNote('Removed. The invite code has changed.')
            })}>{confirm === m.user_id ? 'Tap again to remove' : 'Remove'}</button>}
          </li>)}</ul>
          <button type="button" className={quiet} disabled={busy || (owner && !!current.ended_on)} onClick={() => confirm !== 'exit' ? setConfirm('exit') : attempt(async () => { await (owner ? api.endLeague(current.id) : api.removeMember(current.id, uid)); await done() })}>
            <BusyLabel busy={busy} working="Working…">{confirm === 'exit' ? 'Tap again to confirm' : owner ? 'End league' : 'Leave league'}</BusyLabel>
          </button>
          <button type="button" className={quiet} onClick={() => go('list')}>Back</button>
        </>}
        <p role="status" className="text-sm text-muted">{note}</p>
      </div>
    </Sheet>
  )
}
