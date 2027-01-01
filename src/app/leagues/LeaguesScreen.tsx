import artTrail from '../../assets/bg-trail.webp'
import artNight from '../../assets/bg-night.webp'
import artToday from '../../assets/bg-today.webp'
import artProgress from '../../assets/bg-progress.webp'
import peak from '../../assets/bg-peak.webp'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useInnerScreen } from '../../components/inner'
import { Sheet } from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { useBackLayer } from '../../lib/backstack'
import { Icon } from '../../icons'
import { BusyLabel, useBusy } from '../../components/Busy'
import { GoogleButton } from '../../components/GoogleButton'
import { ConfirmSheet, SegmentedControl, SettingsGroup, SettingsRow } from '../../components/settings'
import { Picker } from '../../components/Picker'
import { Standings } from './Standings'
import { Results, TrophyShelf } from './Results'
import { myProfile, profilesOf } from '../../lib/profile'
import { Avatar, ProfileEditor } from './ProfileEditor'
import { useAccount } from '../../lib/account'
import { isNative } from '../../lib/native'
import { JOIN_INVITE, clearInvite, inviteLink, isCode, readInvite } from '../../lib/invite'
import * as api from '../../lib/leagues'

const field = 'h-12 w-full rounded-control border border-[color-mix(in_srgb,currentColor_20%,transparent)] bg-transparent px-3'
const PRIVACY = 'Members see your name, photo, weekly totals and streak. Never your habit names.'
const CLOSED = { ended: 'This league has ended.', closed: 'This league is past halfway, so it isn’t taking new members.', full: 'This league is full.' }
const FAILED = 'That didn’t work. Check your connection and try again.'
const TOO_MANY = 'You can be in 5 leagues at once. Leave one, or wait for one to finish.'

const gold = 'h-14 w-full rounded-control font-semibold text-[var(--on-gold)] shadow-[0_10px_24px_-12px_var(--gold-to)] disabled:opacity-50'
const goldBg = { background: 'linear-gradient(90deg, var(--gold-from), var(--gold-to))' }
const link = 'h-12 w-full rounded-control text-sm font-semibold text-muted'
const length = (weeks: number) => (weeks === 4 ? '1 month' : `${weeks} week${weeks > 1 ? 's' : ''}`)
const day = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const inDays = (n: number) => api.localDay(new Date(Date.now() + n * 864e5))

const THEMES = [['Summit', peak], ['Trail', artTrail], ['Night', artNight], ['Dawn', artToday], ['Ascent', artProgress]] as const
const art = (theme = 1) => THEMES[theme - 1]?.[1] ?? peak
const LIMITS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30]
const Waiting = () => <div role="status" aria-label="Loading" className="grid grid-cols-1 gap-3"><div className="h-40 animate-pulse rounded-card bg-tint" /><div className="h-16 animate-pulse rounded-card bg-tint" /></div>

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
        <dt className="text-xs text-muted">{label}</dt><dd className="serif text-xl">{value || <Bone className="mx-auto my-1 h-5 w-10" />}</dd>
      </div>)}
    </dl>
  )
}

const Bone = ({ className }: { className: string }) => <span aria-hidden="true" className={`block animate-pulse rounded-card bg-tint motion-reduce:animate-none ${className}`} />
const CACHE = 'telos.leagues.cache'
type Saved = { uid: string; leagues: api.League[]; members: Record<string, api.Member[]> }
/** The last good answer, shown at once while a fresh one loads. Only ever for the same account. */
const readSaved = (uid?: string): Saved | null => {
  try { const c = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as Saved | null; return c && c.uid === uid ? c : null } catch { return null }
}
const save = (next: Saved) => { try { localStorage.setItem(CACHE, JSON.stringify(next)) } catch { /* storage unavailable */ } }

/** A pushed page: the way back stays at the top and the main button at the bottom. */
function Page({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  useInnerScreen()
  useEffect(() => { document.getElementById('scroller')?.scrollTo(0, 0) }, [])
  return (
    <div className="pb-40">
      <header className="sticky top-0 z-20 -mx-5 mb-3 flex items-center gap-1 bg-[var(--bg)] px-2 py-2">
        <button type="button" onClick={onBack} aria-label="Back" className="grid size-12 shrink-0 place-items-center"><Icon name="chevronLeft" /></button>
        <h1 className="serif truncate text-2xl">{title}</h1>
      </header>
      <div className="grid grid-cols-1 gap-3">{children}</div>
    </div>
  )
}

const Pinned = ({ children }: { children: ReactNode }) => <><div className="h-4" /><div className="fixed inset-x-0 bottom-0 z-20 bg-[var(--bg)] px-5 pb-[calc(var(--safe-b)+12px)] pt-3"><div className="mx-auto max-w-[440px]">{children}</div></div></>

export function LeaguesScreen() {
  const account = useAccount()
  const [view, setView] = useState<'list' | 'create' | 'join' | 'league'>(() => (readInvite() ? 'join' : 'list'))
  const toast = useToast()
  const [leagues, setLeagues] = useState<api.League[] | null>(() => readSaved(account?.id)?.leagues ?? null)
  const [failed, setFailed] = useState(false)
  const [loadingPeople, setLoadingPeople] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [created, setCreated] = useState(false)
  const [armed, setArmed] = useState(true)
  const [mine, setMine] = useState<Awaited<ReturnType<typeof myProfile>> | undefined>(undefined) // undefined while loading
  const [faces, setFaces] = useState<Awaited<ReturnType<typeof profilesOf>>>({})
  const [editing, setEditing] = useState(false)
  const loadMine = useCallback(async () => { try { setMine(await myProfile()) } catch { setMine(undefined) } }, [])
  useEffect(() => { if (account) void loadMine() }, [account, loadMine])
  const [current, setCurrent] = useState<api.League | null>(null)
  const [people, setPeople] = useState<api.Member[]>([])
  const [uid, setUid] = useState('')
  const [code, setCode] = useState(() => readInvite() ?? '')
  const [found, setFound] = useState<api.Preview | null>(null)
  const [form, setForm] = useState({ name: '', weeks: 2, minActive: 4, startsOn: inDays((8 - new Date().getDay()) % 7), theme: 1, maxMembers: 10 })
  const [looking, setLooking] = useState(() => !!readInvite())
  type Ask = { kind: 'leave' } | { kind: 'end' } | { kind: 'discard' } | { kind: 'remove'; member: api.Member } | { kind: 'handover'; member: api.Member }
  const [manage, setManage] = useState(false)
  const [newName, setNewName] = useState<string | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [note, setNote] = useState('')
  const [busy, run] = useBusy()
  const [from, setFrom] = useState<string | null>(null) // the league a rematch continues
  const [offers, setOffers] = useState<api.Rematch[]>([])
  useEffect(() => { if (account && view === 'list') void api.rematches().then(setOffers).catch(() => {}) }, [account, view])
  const [results, setResults] = useState<api.Result[]>([])
  // Extras: if this fails (or the database isn't updated yet) the leagues still work.
  useEffect(() => { if (account) void api.results().then(setResults).catch(() => {}) }, [account])
  const final = current ? results.filter((r) => r.league_id === current.id) : []
  const rerun = (l: api.League) => { setForm({ name: l.name, weeks: l.weeks, minActive: l.min_active, startsOn: inDays((8 - new Date().getDay()) % 7), theme: l.theme, maxMembers: l.max_members }); go('create'); setFrom(l.id) }

  // Pictures and handles are extras: the list still works if they can't be fetched.
  const ids = people.map((p) => p.user_id).join()
  useEffect(() => { if (ids) void profilesOf(ids.split(',')).then(setFaces).catch(() => {}) }, [ids, mine])
  const attempt = (action: () => Promise<unknown>) => void run(async () => {
    setNote('')
    try { await action() } catch (e) { setNote((e as { message?: string }).message?.includes('too many') ? TOO_MANY : FAILED) }
  })
  const load = useCallback(async () => {
    setFailed(false)
    try {
      const id = await api.myId(); const all = await api.myLeagues()
      setUid(id); setLeagues(all); save({ uid: id, leagues: all, members: readSaved(id)?.members ?? {} })
    } catch { setFailed(true) }
  }, [])
  useEffect(() => { if (account) void load() }, [account, load])

  const look = async (invite: string) => {
    const p = await api.preview(invite)
    setFound(p)
    if (!p) { setNote('No league has that code. Ask for a new link.'); clearInvite() }
  }
  // A link tapped while this screen is already open.
  useEffect(() => {
    const join = () => {
      const invite = readInvite()
      if (!invite) return
      setView('join'); setCode(invite); setFound(null); setNote('')
      if (account) { setLooking(true); void look(invite).catch(() => setNote(FAILED)).finally(() => setLooking(false)) }
    }
    window.addEventListener(JOIN_INVITE, join)
    return () => window.removeEventListener(JOIN_INVITE, join)
  }, [account]) // eslint-disable-line react-hooks/exhaustive-deps
  // An invite link opens straight on its preview.
  useEffect(() => { if (account && view === 'join' && readInvite()) void look(code).catch(() => setNote(FAILED)).finally(() => setLooking(false)) }, [account]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (next: typeof view) => { setView(next); setNote(''); setAsk(null); setArmed(true); setCreated(false); setFrom(null) }
  // Leaving the tab goes back to the list, unless an invite is still waiting.
  useEffect(() => () => { if (!readInvite()) { setView('list'); setAsk(null); setChoosing(false); setNote('') } }, [])
  const show = (l: api.League) => {
    const saved = readSaved(uid || account?.id)?.members[l.id]
    setCurrent(l); setPeople(saved ?? []); setLoadingPeople(!saved); go('league')
    void api.members(l.id).then((who) => {
      setPeople(who)
      const c = readSaved(account?.id); if (c) save({ ...c, members: { ...c.members, [l.id]: who } })
    }).catch(() => setNote(FAILED)).finally(() => setLoadingPeople(false))
  }
  const done = async () => { void load(); clearInvite(); setFound(null); setCode(''); setLooking(false); go('list') }
  // Everything is fetched before the screen changes, so the old form never shows again in between.
  const enter = async (id: string) => {
    const [all, who] = await Promise.all([api.myLeagues(), api.members(id)])
    setLoadingPeople(false); setLeagues(all); setCurrent(all.find((l) => l.id === id) ?? null); setPeople(who)
    clearInvite(); setFound(null); setCode(''); go('league')
  }
  const share = async (l: api.League) => {
    const url = inviteLink(l.code, l.theme)
    const text = `Join my Telos league “${l.name}”`
    if (isNative()) {
      // The Android app has no browser share, so use the phone's own share menu. Closing it is not an error.
      try { const { Share } = await import('@capacitor/share'); await Share.share({ title: l.name, text, url }) }
      catch (e) { if (!/cancel/i.test(String((e as Error)?.message))) void toast({ message: 'Couldn’t share. Use Copy invite link or the code.' }) }
      return
    }
    try {
      if (navigator.share) await navigator.share({ title: l.name, text: `Join my Telos league “${l.name}”`, url })
      else { await navigator.clipboard.writeText(url); void toast({ message: 'Invite link copied' }) }
    } catch { toast({ message: 'Couldn’t share. Use Copy invite link or the code.' }) }
  }
  const owner = !!current && current.owner_id === (uid || account?.id)
  const dirty = view === 'create' && !!form.name.trim()
  const back = () => {
    if (dirty) return setAsk({ kind: 'discard' })
    void done().catch(() => go('list'))
  }
  useBackLayer(view !== 'list' && armed, () => { setArmed(false); back() })

  const copy = !ask ? null : ask.kind === 'discard' ? { title: 'Discard this league?', body: 'What you’ve filled in will be lost.', label: 'Discard' }
    : ask.kind === 'leave' ? { title: 'Leave this league?', body: 'Your scores in it are removed. You can only rejoin with an invite, before halfway.', label: 'Leave league' }
    : ask.kind === 'end' ? { title: 'End this league?', body: 'It ends for everyone today. This can’t be undone.', label: 'End league' }
    : ask.kind === 'handover' ? { title: `Make ${ask.member.display_name} the creator?`, body: 'They can rename, remove members and end the league. You can’t take the role back yourself.', label: 'Hand over' }
    : { title: `Remove ${ask.member.display_name}?`, body: 'Their scores are removed and the invite code changes, so the old link stops working.', label: 'Remove' }
  const confirmed = () => attempt(async () => {
    if (ask?.kind === 'discard') { setForm((v) => ({ ...v, name: '' })); go('list'); return }
    if (!current || !ask) return
    try {
      if (ask.kind === 'handover') {
        await api.handOver(current.id, ask.member.user_id)
        setCurrent({ ...current, owner_id: ask.member.user_id }); void load(); toast({ message: 'League handed over' })
      } else if (ask.kind === 'remove') {
        await api.removeMember(current.id, ask.member.user_id)
        setPeople((all) => all.filter((p) => p.user_id !== ask.member.user_id))
        const code = await api.newCode(current.id); setCurrent({ ...current, code }); toast({ message: 'Removed. The invite code has changed.' })
      } else {
        await (ask.kind === 'end' ? api.endLeague(current.id) : api.removeMember(current.id, uid)); await done()
        toast({ message: ask.kind === 'end' ? 'League ended' : 'You left the league' })
      }
    } finally { setAsk(null) }
  })

  const content = (<>
        {!account ? <>
          <Hero eyebrow={code ? 'You’re invited' : 'Friend leagues'} title="Lock in together" line={`Sign in to ${code ? 'see your invite' : 'create or join a league'}.`} />
          <GoogleButton from="account" onProblem={setNote} />
        </> : view === 'list' ? <>
          <Hero eyebrow="Private · 2 to 30 friends" title="Lock in together" line="Same weeks, your own habits, one leaderboard." />
          {leagues === null && !failed && <Waiting />}
          {mine !== undefined && <button type="button" onClick={() => setEditing(true)} className="flex min-h-16 items-center gap-3 rounded-card bg-surface px-4 text-left">
            <Avatar name={account.name} src={mine?.photo} />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{account.name}</span><span className="block truncate text-sm text-muted">{mine ? `@${mine.handle}` : 'Choose your handle'}</span></span>
            <Icon name="chevronRight" size={17} />
          </button>}
          <Sheet open={editing} onClose={() => setEditing(false)} title="League profile" size="auto"><div className="pb-4">{editing && <ProfileEditor name={account.name} mine={mine ?? null} onSaved={loadMine} />}</div></Sheet>
          {failed && <div role="alert" className="grid grid-cols-1 gap-2 rounded-card bg-surface p-4 text-center"><p>{navigator.onLine === false ? 'You’re offline.' : 'Couldn’t load your leagues.'}</p><button type="button" className="h-12 btn btn-secondary" onClick={() => void load()}>Try again</button></div>}
          {!!leagues?.length && <div className="-mt-4"><SettingsGroup title="Your leagues">{leagues.map((l) => <SettingsRow key={l.id} icon="star" label={l.name} hint={`${length(l.weeks)} · ${l.ended_on ? 'ended' : `from ${day(l.starts_on)}`}`} onClick={() => show(l)} />)}</SettingsGroup></div>}
          {leagues?.length === 0 && <>
            <button type="button" className={gold} style={goldBg} onClick={() => go('create')}>Create a league</button>
            <button type="button" className="h-14 w-full btn btn-secondary" onClick={() => go('join')}>Join with a code</button>
          </>}
          {offers.map((o) => <div key={o.code} className="grid grid-cols-1 gap-3 rounded-card border border-[color-mix(in_srgb,var(--gold)_45%,transparent)] bg-surface p-4">
            <p className="min-w-0 break-words"><strong>{o.by_name}</strong> started a rematch: {o.name}</p>
            <button type="button" className={gold} style={goldBg} disabled={busy} onClick={() => { go('join'); setCode(o.code); attempt(() => look(o.code)) }}>View and join</button>
          </div>)}
          <TrophyShelf results={results.filter((r) => r.user_id === account.id)} onOpen={(id) => { const l = leagues?.find((x) => x.id === id); if (l) show(l) }} />
          {!!leagues?.length && <button type="button" aria-label="Create or join a league" onClick={() => setChoosing(true)} className="fixed bottom-[calc(var(--bottom-space)+20px)] right-[max(20px,calc(50%-220px))] z-20 grid size-14 place-items-center rounded-full bg-ink text-on-ink shadow-lg"><Icon name="plus" size={24} /></button>}
          <Sheet open={choosing} onClose={() => setChoosing(false)} title="Add a league" size="auto">
            <div className="grid grid-cols-1 gap-3 pb-4">
              <button type="button" className={gold} style={goldBg} onClick={() => { setChoosing(false); go('create') }}>Create a league</button>
              <button type="button" className="h-14 w-full btn btn-secondary" onClick={() => { setChoosing(false); go('join') }}>Join with a code</button>
            </div>
          </Sheet>
        </> : (view === 'create' || view === 'join') && mine === null ? <ProfileEditor name={account.name} mine={null} onSaved={loadMine} /> : view === 'create' ? <>
          <label className="grid grid-cols-1 gap-2 text-[13px] font-semibold text-muted">League name<input className={`${field} text-base font-normal text-ink`} placeholder="Morning crew" maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <p className="text-[13px] font-semibold text-muted">Length</p>
          <SegmentedControl name="league-length" label="Length" value={form.weeks} onChange={(weeks) => setForm({ ...form, weeks })} options={[1, 2, 4].map((n) => ({ value: n, label: length(n) }))} />
          <p className="text-[13px] font-semibold text-muted">Active days needed each week</p>
          <SegmentedControl name="league-days" label="Active days needed each week" value={form.minActive} onChange={(minActive) => setForm({ ...form, minActive })} options={[3, 4, 5, 6, 7].map((n) => ({ value: n, label: String(n) }))} />
          <p className="text-[13px] font-semibold text-muted">Starts</p>
          <SegmentedControl name="league-start" label="Starts" value={form.startsOn} onChange={(startsOn) => setForm({ ...form, startsOn })} options={[{ value: inDays(0), label: 'Today' }, { value: inDays(1), label: 'Tomorrow' }, { value: inDays((8 - new Date().getDay()) % 7 || 7), label: 'Monday' }].filter((o, i, all) => all.findIndex((x) => x.value === o.value) === i)} />
          <p className="text-[13px] font-semibold text-muted">Theme</p>
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-5 gap-2">{THEMES.map(([name, src], i) => <button key={name} type="button" role="radio" aria-checked={form.theme === i + 1} onClick={() => setForm({ ...form, theme: i + 1 })} className="grid grid-cols-1 gap-1 text-[11px] text-muted"><img src={src} alt="" className={`h-16 w-full rounded-[12px] object-cover ${form.theme === i + 1 ? 'ring-2 ring-[var(--gold)]' : 'opacity-70'}`} />{name}</button>)}</div>
          <Picker label="Most members" value={form.maxMembers} options={LIMITS} onChange={(maxMembers) => setForm({ ...form, maxMembers })} />
          <p className="rounded-card bg-tint p-3 text-xs leading-5 text-muted">Each scheduled day counts at least 10 habits. {PRIVACY}</p>
          <Pinned><button type="button" className={gold} style={goldBg} disabled={busy || !form.name.trim()} onClick={() => attempt(async () => { const made = await api.createLeague({ ...form, displayName: account.name }); if (from) await api.linkRematch(from, made).catch(() => {}); await enter(made); setForm((v) => ({ ...v, name: '' })); setCreated(true) })}><BusyLabel busy={busy} working="Creating…">Create league</BusyLabel></button></Pinned>
        </> : view === 'join' && looking ? <Waiting /> : view === 'join' ? <>
          {found ? <>
            <Hero theme={found.theme} eyebrow={found.inviter ? `${found.inviter} invited you` : 'You’re invited'} title={found.name} line={`${length(found.weeks)} · starts ${day(found.starts_on)}`} />
            <Stats items={[[`${found.members}/${found.max_members}`, 'members'], [String(found.min_active), 'days a week'], ['10', 'daily minimum']]} />
            {found.status === 'open' ? <>
              <p className="px-1 text-xs leading-5 text-muted">{PRIVACY}</p>
              {mine && !mine.photo && <button type="button" onClick={() => setEditing(true)} className="h-12 w-full btn btn-secondary">Add your picture</button>}
              <Sheet open={editing} onClose={() => setEditing(false)} title="League profile" size="auto"><div className="pb-4">{editing && <ProfileEditor name={account.name} mine={mine ?? null} onSaved={loadMine} />}</div></Sheet>
              <Pinned><button type="button" className={gold} style={goldBg} disabled={busy} onClick={() => attempt(async () => { await enter(await api.join(code, account.name)); toast({ message: 'You’ve joined the league' }) })}><BusyLabel busy={busy} working="Joining…">Join league</BusyLabel></button></Pinned>
            </> : <p className="text-center">{found.status === 'member' ? 'You’re already in this league.' : CLOSED[found.status]}</p>}
          </> : <>
            <Hero eyebrow="Join a league" title="Enter your code" line="Eight letters and numbers from your friend." />
            <input aria-label="Invite code" className={`${field} h-16 text-center text-2xl font-semibold tracking-[0.3em]`} maxLength={8} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <Pinned><button type="button" className={gold} style={goldBg} disabled={busy || !isCode(code)} onClick={() => attempt(() => look(code))}><BusyLabel busy={busy} working="Looking…">Find league</BusyLabel></button></Pinned>
          </>}
        </> : current && <>
          <Hero theme={current.theme} eyebrow={created ? 'League created' : current.ended_on || api.localDay() > api.lastDay(current) ? 'Ended' : `${current.starts_on > api.localDay() ? 'Starts' : 'Started'} ${day(current.starts_on)}`} title={current.name} line={created ? 'Now invite your friends.' : current.starts_on > api.localDay() ? `Starts in ${Math.round((Date.parse(current.starts_on) - Date.parse(api.localDay())) / 864e5)} day(s). Invite your friends now.` : undefined} />
          <Stats items={[[length(current.weeks), 'length'], [String(current.min_active), 'days a week'], [loadingPeople ? '' : `${people.length}/${current.max_members}`, 'members']]} />
          {mine === null && <button type="button" onClick={() => setEditing(true)} className="h-14 w-full btn btn-secondary">Choose your handle</button>}
          <Sheet open={editing} onClose={() => setEditing(false)} title="League profile" size="auto"><div className="pb-4">{editing && <ProfileEditor name={account.name} mine={mine ?? null} onSaved={loadMine} />}</div></Sheet>
          {final.length > 0 ? <Results results={final} faces={faces} uid={uid || account.id} onAgain={() => rerun(current)} /> : <Standings league={current} art={art(current.theme)} people={people} faces={faces} uid={uid || account.id} />}
          {!final.length && !current.ended_on && <div className="rounded-card border border-[color-mix(in_srgb,var(--gold)_45%,transparent)] bg-surface p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Invite code</p>
            <p className="serif my-2 text-3xl tracking-[0.22em]">{current.code}</p>
            <button type="button" className={gold} style={goldBg} onClick={() => void share(current)}>Share invite link</button>
            <button type="button" className="mt-2 h-12 w-full btn btn-secondary" onClick={() => void navigator.clipboard.writeText(inviteLink(current.code, current.theme)).then(() => void toast({ message: 'Invite link copied' }), () => void toast({ message: 'Couldn’t copy. Share the code instead.' }))}>Copy invite link</button>
          </div>}
          {owner && <button type="button" className="h-12 w-full btn btn-secondary" onClick={() => setNewName(current.name)}>Rename league</button>}
          <Sheet open={newName !== null} onClose={() => setNewName(null)} title="Rename league" size="auto">
            <div className="grid grid-cols-1 gap-3 pb-4">
              <input aria-label="League name" className={field} maxLength={40} value={newName ?? ''} onChange={(e) => setNewName(e.target.value)} />
              <button type="button" className="h-12 w-full btn btn-primary" disabled={busy || !newName?.trim()} onClick={() => attempt(async () => {
                const name = newName!.trim()
                try { await api.rename(current.id, name); setCurrent({ ...current, name }); void load(); toast({ message: 'League renamed' }) } finally { setNewName(null) }
              })}><BusyLabel busy={busy} working="Saving…">Save name</BusyLabel></button>
            </div>
          </Sheet>
          {owner && <button type="button" className="h-12 w-full btn btn-secondary" onClick={() => setManage(true)}>Manage members</button>}
          <Sheet open={manage} onClose={() => setManage(false)} title="Manage members" size="auto"><div className="grid grid-cols-1 gap-3 pb-4">
          {owner && <Picker label="Most members" value={current.max_members} options={LIMITS.filter((n) => n >= people.length)} disabled={busy} onChange={(top) => attempt(async () => { await api.setLimit(current.id, top); setCurrent({ ...current, max_members: top }) })} />}
          <div ><SettingsGroup title="Members">{loadingPeople && [0, 1].map((i) => <div key={i} className="flex min-h-16 items-center gap-3 px-4"><Bone className="size-9 !rounded-full" /><Bone className="h-4 w-32" /></div>)}{people.map((m) => <div key={m.user_id} className="flex min-h-16 flex-wrap items-center gap-x-3 px-4 py-2">
            <Avatar name={m.display_name} src={faces[m.user_id]?.photo ?? m.avatar_url} />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{m.display_name}{m.user_id === uid ? ' (you)' : ''}</span><span className="block truncate text-sm text-muted">{faces[m.user_id] ? `@${faces[m.user_id].handle}` : 'No handle yet'}</span></span>
            {owner && m.user_id !== uid && <button type="button" disabled={busy} className="min-h-12 text-sm font-semibold text-muted" aria-label={`Make ${m.display_name} the creator`} onClick={() => { setManage(false); setAsk({ kind: 'handover', member: m }) }}>Make creator</button>}
            {owner && m.user_id !== uid && <button type="button" disabled={busy} className="min-h-12 text-sm font-semibold text-danger" onClick={() => { setManage(false); setAsk({ kind: 'remove', member: m }) }}>Remove</button>}
          </div>)}</SettingsGroup></div>
          </div></Sheet>
          <button type="button" className={`${link} text-danger`} disabled={busy || (owner && !!current.ended_on)} onClick={() => setAsk({ kind: owner ? 'end' : 'leave' })}>{owner ? 'End league' : 'Leave league'}</button>
        </>}
        <ConfirmSheet open={!!ask} onClose={() => setAsk(null)} title={copy?.title ?? ''} body={copy?.body ?? ''} confirmLabel={copy?.label ?? ''} danger busy={busy} onConfirm={confirmed} />
        <p role="status" className="text-sm text-muted">{note}</p>
  </>)
  if (view === 'list' || !account) return <div className="grid grid-cols-1 gap-3 pb-28 pt-4"><h1 className="serif text-[32px] leading-10">Leagues</h1>{content}</div>
  const title = view === 'create' ? 'New league' : view === 'join' ? 'Join a league' : current?.name ?? 'League'
  return <Page key={view} title={title} onBack={back}>{content}</Page>
}
