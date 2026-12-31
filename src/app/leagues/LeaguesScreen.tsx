import artTrail from '../../assets/bg-trail.webp'
import artNight from '../../assets/bg-night.webp'
import artToday from '../../assets/bg-today.webp'
import artProgress from '../../assets/bg-progress.webp'
import peak from '../../assets/bg-peak.webp'
import { useCallback, useEffect, useState } from 'react'
import { BusyLabel, useBusy } from '../../components/Busy'
import { GoogleButton } from '../../components/GoogleButton'
import { ConfirmSheet, SegmentedControl, SettingsGroup, SettingsRow } from '../../components/settings'
import { Picker } from '../../components/Picker'
import { useAccount } from '../../lib/account'
import { clearInvite, inviteLink, isCode, readInvite } from '../../lib/invite'
import * as api from '../../lib/leagues'

const field = 'h-12 w-full rounded-control border border-[color-mix(in_srgb,currentColor_20%,transparent)] bg-transparent px-3'
const PRIVACY = 'Members see your name, photo, weekly totals and streak. Never your habit names.'
const CLOSED = { ended: 'This league has ended.', closed: 'This league is past halfway, so it isn’t taking new members.', full: 'This league is full.' }
const FAILED = 'That didn’t work. Check your connection and try again.'

const gold = 'h-14 w-full rounded-control font-semibold text-[var(--on-gold)] shadow-[0_10px_24px_-12px_var(--gold-to)] disabled:opacity-50'
const goldBg = { background: 'linear-gradient(90deg, var(--gold-from), var(--gold-to))' }
const link = 'h-12 w-full rounded-control text-sm font-semibold text-muted'
const length = (weeks: number) => (weeks === 4 ? '1 month' : `${weeks} week${weeks > 1 ? 's' : ''}`)
const day = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const inDays = (n: number) => api.localDay(new Date(Date.now() + n * 864e5))

const THEMES = [['Summit', peak], ['Trail', artTrail], ['Night', artNight], ['Dawn', artToday], ['Ascent', artProgress]] as const
const art = (theme = 1) => THEMES[theme - 1]?.[1] ?? peak
const LIMITS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30]
const Waiting = () => <div role="status" aria-label="Loading" className="grid gap-3"><div className="h-40 animate-pulse rounded-card bg-tint" /><div className="h-16 animate-pulse rounded-card bg-tint" /></div>

function Hero({ eyebrow, title, line, theme }: { eyebrow: string; title: string; line?: string; theme?: number }) {
  return (
    <div className="relative flex min-h-40 flex-col justify-end overflow-hidden rounded-card bg-cover bg-center p-4 text-white" style={{ backgroundImage: `linear-gradient(to top, rgb(6 11 24 / 0.9), rgb(6 11 24 / 0.15)), url(${art(theme)})` }}>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--gold-from)]">{eyebrow}</p>
      <p className="serif break-words text-[28px] leading-8">{title}</p>
      {line && <p className="mt-1 text-sm text-white/80">{line}</p>}
    </div>
  )
}

function Stats({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map(([value, label]) => <div key={label} className="flex flex-col-reverse rounded-card bg-surface px-2 py-3 text-center shadow-[0_1px_0_var(--line)]">
        <dt className="text-xs text-muted">{label}</dt><dd className="serif text-xl">{value}</dd>
      </div>)}
    </dl>
  )
}

export function LeaguesScreen() {
  const account = useAccount()
  const [view, setView] = useState<'list' | 'create' | 'join' | 'league'>(() => (readInvite() ? 'join' : 'list'))
  const [leagues, setLeagues] = useState<api.League[] | null>(null)
  const [current, setCurrent] = useState<api.League | null>(null)
  const [people, setPeople] = useState<api.Member[]>([])
  const [uid, setUid] = useState('')
  const [code, setCode] = useState(() => readInvite() ?? '')
  const [found, setFound] = useState<api.Preview | null>(null)
  const [form, setForm] = useState({ name: '', weeks: 2, minActive: 4, startsOn: api.localDay(), theme: 1, maxMembers: 10 })
  const [looking, setLooking] = useState(() => !!readInvite())
  type Ask = { kind: 'leave' } | { kind: 'end' } | { kind: 'remove'; member: api.Member }
  const [ask, setAsk] = useState<Ask | null>(null)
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
  useEffect(() => { if (account && view === 'join' && readInvite()) void look(code).catch(() => setNote(FAILED)).finally(() => setLooking(false)) }, [account]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (next: typeof view) => { setView(next); setNote(''); setAsk(null) }
  const show = (l: api.League) => { setCurrent(l); setPeople([]); go('league'); void api.members(l.id).then(setPeople).catch(() => setNote(FAILED)) }
  const done = async () => { await load(); clearInvite(); setFound(null); setCode(''); setLooking(false); go('list') }
  // Everything is fetched before the screen changes, so the old form never shows again in between.
  const enter = async (id: string) => {
    const [all, who] = await Promise.all([api.myLeagues(), api.members(id)])
    setLeagues(all); setCurrent(all.find((l) => l.id === id) ?? null); setPeople(who)
    clearInvite(); setFound(null); setCode(''); go('league')
  }
  const share = async (l: api.League) => {
    const url = inviteLink(l.code, l.theme)
    try {
      if (navigator.share) await navigator.share({ title: l.name, text: `Join my Telos league “${l.name}”`, url })
      else { await navigator.clipboard.writeText(url); setNote('Link copied') }
    } catch { setNote(`Share this link: ${url}`) }
  }
  const owner = !!current && current.owner_id === uid

  const copy = !ask ? null : ask.kind === 'leave' ? { title: 'Leave this league?', body: 'Your scores in it are removed. You can only rejoin with an invite, before halfway.', label: 'Leave league' }
    : ask.kind === 'end' ? { title: 'End this league?', body: 'It ends for everyone today. This can’t be undone.', label: 'End league' }
    : { title: `Remove ${ask.member.display_name}?`, body: 'Their scores are removed and the invite code changes, so the old link stops working.', label: 'Remove' }
  const confirmed = () => attempt(async () => {
    if (!current || !ask) return
    try {
      if (ask.kind === 'remove') {
        await api.removeMember(current.id, ask.member.user_id)
        setPeople((all) => all.filter((p) => p.user_id !== ask.member.user_id))
        const code = await api.newCode(current.id); setCurrent({ ...current, code }); setNote('Removed. The invite code has changed.')
      } else {
        await (ask.kind === 'end' ? api.endLeague(current.id) : api.removeMember(current.id, uid)); await done()
      }
    } finally { setAsk(null) }
  })

  return (
    <div className="grid gap-3 pb-28 pt-4">
        <h1 className="serif text-[32px] leading-10">Leagues</h1>
        {!account ? <>
          <Hero eyebrow={code ? 'You’re invited' : 'Friend leagues'} title="Lock in together" line={`Sign in to ${code ? 'see your invite' : 'create or join a league'}.`} />
          <GoogleButton from="account" onProblem={setNote} />
        </> : view === 'list' ? <>
          <Hero eyebrow="Private · 2 to 30 friends" title="Lock in together" line="Same weeks, your own habits, one leaderboard." />
          {leagues === null && <Waiting />}
          {!!leagues?.length && <div className="-mt-4"><SettingsGroup title="Your leagues">{leagues.map((l) => <SettingsRow key={l.id} icon="star" label={l.name} hint={`${length(l.weeks)} · ${l.ended_on ? 'ended' : `from ${day(l.starts_on)}`}`} onClick={() => show(l)} />)}</SettingsGroup></div>}
          <button type="button" className={gold} style={goldBg} onClick={() => go('create')}>Create a league</button>
          <button type="button" className="h-12 w-full btn btn-secondary" onClick={() => go('join')}>Join with a code</button>
        </> : view === 'create' ? <>
          <label className="grid gap-2 text-[13px] font-semibold text-muted">League name<input className={`${field} text-base font-normal text-ink`} placeholder="Morning crew" maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <p className="text-[13px] font-semibold text-muted">Length</p>
          <SegmentedControl name="league-length" label="Length" value={form.weeks} onChange={(weeks) => setForm({ ...form, weeks })} options={[1, 2, 4].map((n) => ({ value: n, label: length(n) }))} />
          <p className="text-[13px] font-semibold text-muted">Active days needed each week</p>
          <SegmentedControl name="league-days" label="Active days needed each week" value={form.minActive} onChange={(minActive) => setForm({ ...form, minActive })} options={[3, 4, 5, 6, 7].map((n) => ({ value: n, label: String(n) }))} />
          <p className="text-[13px] font-semibold text-muted">Starts</p>
          <SegmentedControl name="league-start" label="Starts" value={form.startsOn} onChange={(startsOn) => setForm({ ...form, startsOn })} options={[{ value: inDays(0), label: 'Today' }, { value: inDays(1), label: 'Tomorrow' }, { value: inDays((8 - new Date().getDay()) % 7 || 7), label: 'Monday' }].filter((o, i, all) => all.findIndex((x) => x.value === o.value) === i)} />
          <p className="text-[13px] font-semibold text-muted">Theme</p>
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-5 gap-2">{THEMES.map(([name, src], i) => <button key={name} type="button" role="radio" aria-checked={form.theme === i + 1} onClick={() => setForm({ ...form, theme: i + 1 })} className="grid gap-1 text-[11px] text-muted"><img src={src} alt="" className={`h-16 w-full rounded-[12px] object-cover ${form.theme === i + 1 ? 'ring-2 ring-[var(--gold)]' : 'opacity-70'}`} />{name}</button>)}</div>
          <Picker label="Most members" value={form.maxMembers} options={LIMITS} onChange={(maxMembers) => setForm({ ...form, maxMembers })} />
          <p className="rounded-card bg-tint p-3 text-xs leading-5 text-muted">Each scheduled day counts at least 10 habits. {PRIVACY}</p>
          <button type="button" className={gold} style={goldBg} disabled={busy || !form.name.trim()} onClick={() => attempt(async () => { await enter(await api.createLeague({ ...form, displayName: account.name })) })}><BusyLabel busy={busy} working="Creating…">Create league</BusyLabel></button>
          <button type="button" className={link} onClick={() => go('list')}>Back</button>
        </> : view === 'join' && looking ? <Waiting /> : view === 'join' ? <>
          {found ? <>
            <Hero theme={found.theme} eyebrow="You’re invited" title={found.name} line={`${length(found.weeks)} · starts ${day(found.starts_on)}`} />
            <Stats items={[[`${found.members}/${found.max_members}`, 'members'], [String(found.min_active), 'days a week'], ['10', 'daily minimum']]} />
            {found.status === 'open' ? <>
              <p className="px-1 text-xs leading-5 text-muted">{PRIVACY}</p>
              <button type="button" className={gold} style={goldBg} disabled={busy} onClick={() => attempt(async () => { await enter(await api.join(code, account.name)) })}><BusyLabel busy={busy} working="Joining…">Join league</BusyLabel></button>
            </> : <p className="text-center">{found.status === 'member' ? 'You’re already in this league.' : CLOSED[found.status]}</p>}
          </> : <>
            <Hero eyebrow="Join a league" title="Enter your code" line="Eight letters and numbers from your friend." />
            <input aria-label="Invite code" className={`${field} h-16 text-center text-2xl font-semibold tracking-[0.3em]`} maxLength={8} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button type="button" className={gold} style={goldBg} disabled={busy || !isCode(code)} onClick={() => attempt(() => look(code))}><BusyLabel busy={busy} working="Looking…">Find league</BusyLabel></button>
          </>}
          <button type="button" className={link} onClick={() => void done()}>Back</button>
        </> : current && <>
          <Hero theme={current.theme} eyebrow={current.ended_on ? 'Ended' : `Starts ${day(current.starts_on)}`} title={current.name} line="Standings arrive in the next update." />
          <Stats items={[[length(current.weeks), 'length'], [String(current.min_active), 'days a week'], [people.length ? `${people.length}/${current.max_members}` : '…', 'members']]} />
          <div className="rounded-card border border-[color-mix(in_srgb,var(--gold)_45%,transparent)] bg-surface p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Invite code</p>
            <p className="serif my-2 text-3xl tracking-[0.22em]">{current.code}</p>
            <button type="button" className={gold} style={goldBg} onClick={() => void share(current)}>Share invite link</button>
            <button type="button" className="mt-2 h-12 w-full btn btn-secondary" onClick={() => void navigator.clipboard.writeText(inviteLink(current.code, current.theme)).then(() => setNote('Invite link copied'), () => setNote(inviteLink(current.code, current.theme)))}>Copy invite link</button>
          </div>
          {owner && <Picker label="Most members" value={current.max_members} options={LIMITS.filter((n) => n >= people.length)} disabled={busy} onChange={(top) => attempt(async () => { await api.setLimit(current.id, top); setCurrent({ ...current, max_members: top }) })} />}
          <div className="-mt-4"><SettingsGroup title="Members">{people.map((m) => <div key={m.user_id} className="flex min-h-16 items-center gap-3 px-4">
            <span aria-hidden="true" className="serif grid size-9 shrink-0 place-items-center rounded-full bg-tint text-accent-text">{m.display_name.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{m.display_name}{m.user_id === uid ? ' (you)' : ''}</span>
            {owner && m.user_id !== uid && <button type="button" disabled={busy} className="min-h-12 text-sm font-semibold text-danger" onClick={() => setAsk({ kind: 'remove', member: m })}>Remove</button>}
          </div>)}</SettingsGroup></div>
          <button type="button" className={`${link} text-danger`} disabled={busy || (owner && !!current.ended_on)} onClick={() => setAsk({ kind: owner ? 'end' : 'leave' })}>{owner ? 'End league' : 'Leave league'}</button>
          <button type="button" className={link} onClick={() => go('list')}>Back to leagues</button>
        </>}
        <ConfirmSheet open={!!ask} onClose={() => setAsk(null)} title={copy?.title ?? ''} body={copy?.body ?? ''} confirmLabel={copy?.label ?? ''} danger busy={busy} onConfirm={confirmed} />
        <p role="status" className="text-sm text-muted">{note}</p>
    </div>
  )
}
