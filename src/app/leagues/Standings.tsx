import { useCallback, useEffect, useState } from 'react'
import { useToast } from '../../components/Toast'
import { Sheet } from '../../components/Sheet'
import { SegmentedControl } from '../../components/settings'
import { percent, standings, type Standing, type WeekRow } from '../../domain/leagueScore'
import { supabase } from '../../lib/authClient'
import { SCORES_SENT } from '../../lib/leagueSync'
import { lastDay, localDay, type League, type Member } from '../../lib/leagues'
import { Avatar } from './ProfileEditor'

const CHEERS = { clap: 'Well done', fire: 'On fire', strong: 'Stay strong', star: 'Brilliant' } as const
type Cheer = { from_user: string; to_user: string; reaction: keyof typeof CHEERS; day: string }
type Face = { handle: string; photo: string | null }
const PLACE = ['var(--gold)', '#aeb8c8', '#b9835a']
const Line = ({ score, color }: { score: number; color: string }) => <span aria-hidden="true" className="block h-[3px] w-full overflow-hidden rounded-full bg-tint"><span className="block h-full origin-left rounded-full transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${score}%`, background: color }} /></span>

/** Two fine laurel branches that cradle the leader's portrait. */
const Laurel = () => <svg aria-hidden="true" viewBox="0 0 120 120" className="pointer-events-none absolute inset-0 size-full text-[var(--gold)]" fill="currentColor">
  {[1, -1].map((side) => <g key={side} transform={side < 0 ? 'matrix(-1 0 0 1 120 0)' : undefined}>
    <path d="M57 111C30 109 11 88 11 61c0-13 4-23 11-31" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    {[105, 128, 151, 174, 197, 220].map((a) => <g key={a} transform={`rotate(${a - 90} 60 60)`}><path d="M60 110c3-4 8-5 12-3-3 4-8 5-12 3Z" /><path d="M60 110c2 4 7 7 11 6-1-4-6-7-11-6Z" opacity=".75" /></g>)}
  </g>)}
</svg>

export function Standings({ league, art, people, faces, uid }: { league: League; art: string; people: Member[]; faces: Record<string, Face>; uid: string }) {
  const [weeks, setWeeks] = useState<WeekRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [tab, setTab] = useState(0)
  const [all, setAll] = useState(false)
  const [detail, setDetail] = useState<string | null>(null)
  const [drawn, setDrawn] = useState(false)
  const [cheers, setCheers] = useState<Cheer[]>([])
  const [sending, setSending] = useState(false)
  const toast = useToast()
  useEffect(() => {
    void supabase().from('league_cheers').select('from_user, to_user, reaction, day').eq('league_id', league.id).gte('day', new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10))
      .then(({ data }) => setCheers(Array.isArray(data) ? (data as Cheer[]) : []), () => {})
  }, [league.id])
  const cheer = async (to: string, reaction: Cheer['reaction']) => {
    setSending(true)
    const sent = { from_user: uid, to_user: to, reaction, day: localDay() }
    const { error } = await supabase().from('league_cheers').insert({ ...sent, league_id: league.id })
    setSending(false)
    // 23505: already sent today, perhaps from another device.
    if (!error || error.code === '23505') setCheers((all) => [...all, sent])
    void toast({ message: !error ? 'Cheer sent' : error.code === '23505' ? 'You already cheered them today' : 'Couldn’t send the cheer. Try again.' })
  }
  const load = useCallback(async () => {
    const { data, error } = await supabase().from('league_weeks').select('*').eq('league_id', league.id)
    setFailed(!!error)
    if (!error) setWeeks(data as WeekRow[])
  }, [league.id])
  useEffect(() => {
    void load()
    window.addEventListener(SCORES_SENT, load)
    return () => window.removeEventListener(SCORES_SENT, load)
  }, [load])
  useEffect(() => { if (weeks) requestAnimationFrame(() => setDrawn(true)) }, [weeks])

  if (failed) return <div role="alert" className="grid grid-cols-1 gap-2 rounded-card bg-surface p-4 text-center"><p>Couldn’t load the standings.</p><button type="button" className="h-12 btn btn-secondary" onClick={() => void load()}>Try again</button></div>
  if (!weeks || !people.length) return <div role="status" aria-label="Loading standings" className="grid grid-cols-1 gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-card bg-tint motion-reduce:animate-none" />)}</div>

  const today = localDay()
  const end = league.ended_on ?? lastDay(league)
  const season = { ...league, today, joined: Object.fromEntries(people.map((p) => [p.user_id, p.joined_on])) }
  const ids = people.map((p) => p.user_id)
  const overall = standings(ids, weeks, season)
  const rows = tab ? standings(ids, overall.flatMap((r) => r.rounds).filter((w) => w.round === tab)) : overall
  const started = Math.min(league.weeks, Math.max(0, Math.floor((Date.parse(today) - Date.parse(league.starts_on)) / 6048e5) + 1))
  const left = Math.round((Date.parse(end) - Date.parse(today)) / 864e5) + 1
  const person = (id: string) => people.find((p) => p.user_id === id)!
  const photo = (id: string) => faces[id]?.photo ?? person(id).avatar_url
  const handle = (id: string) => (faces[id] ? `@${faces[id].handle}` : 'No handle yet')
  // No crown on 0% or with nobody to beat.
  const leaders = people.length > 1 ? rows.filter((r) => r.rank === 1 && r.score > 0) : []
  const meta = (r: Standing) => {
    const streak = person(r.user_id).streak
    const change = !tab ? r.change : null
    return <>{streak ? `${streak}-day streak` : 'No streak yet'}{change !== null && <> · <span style={{ color: change > 0 ? '#2fa86a' : change < 0 ? '#b8863b' : undefined }}>{change === 0 ? 'Steady' : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}`}</span></>}</>
  }
  const hint = (r: Standing) => {
    if (r.user_id !== uid) return null
    if (!r.completed) return left > 0 && today >= league.starts_on ? 'Complete a habit to get moving' : null
    const above = rows.filter((o) => o.rank < r.rank).at(-1)
    const gap = above ? above.score - r.score : 0
    return gap ? `${gap} point${gap > 1 ? 's' : ''} behind ${person(above!.user_id).display_name.split(' ')[0]}` : null
  }
  const row = (r: Standing) => (
    <li key={r.user_id}><button type="button" onClick={() => { setAll(false); setDetail(r.user_id) }} className={`grid w-full grid-cols-[1.5rem_2.5rem_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-card border bg-surface p-3 text-left ${r.user_id === uid ? 'border-[var(--gold)]' : 'border-transparent'}`}>
      <span className="serif text-center text-xl" style={{ color: r.score ? PLACE[r.rank - 1] : undefined }}>{r.rank}</span>
      <Avatar name={person(r.user_id).display_name} src={photo(r.user_id)} />
      <span className="min-w-0"><span className="block truncate font-medium">{person(r.user_id).display_name}</span><span className="block truncate text-xs text-muted">{handle(r.user_id)}</span></span>
      <span className="serif text-2xl">{r.score}%</span>
      <span className="col-start-3 col-end-5 mt-2"><Line score={drawn ? r.score : 0} color={(r.score && PLACE[r.rank - 1]) || 'var(--muted)'} /></span>
      <span className="col-start-3 col-end-5 mt-1 text-xs text-muted">{hint(r) ?? meta(r)}</span>
    </button></li>
  )
  const top = rows.filter((r, i) => !leaders.includes(r) && (i < 3 || r.user_id === uid))
  const open = overall.find((r) => r.user_id === detail)
  return (
    <section aria-label="Standings" className="grid grid-cols-1 gap-2">
      {started > 1 && <SegmentedControl name="standings-week" label="Week" value={tab} onChange={setTab} options={[{ value: 0, label: 'Overall' }, ...Array.from({ length: started }, (_, i) => ({ value: i + 1, label: `Week ${i + 1}` }))]} />}
      {cheers.filter((c) => c.to_user === uid && people.some((p) => p.user_id === c.from_user)).slice(-3).map((c) => <p key={c.from_user + c.day} className="min-w-0 break-words rounded-card border border-[color-mix(in_srgb,var(--gold)_45%,transparent)] bg-surface px-4 py-3 text-sm"><strong>{person(c.from_user).display_name.split(' ')[0]}</strong> cheered you: {CHEERS[c.reaction]}</p>)}
      {today >= league.starts_on && left > 0 && <p className="px-1 text-xs text-muted">{left === 1 ? 'Last day' : `${left} days left`}</p>}
      {leaders.length > 0 && <div className="grid grid-cols-1 gap-3 rounded-card border border-[color-mix(in_srgb,var(--gold)_45%,transparent)] bg-[#0a1020] bg-cover bg-center p-4 text-center text-white" style={{ backgroundImage: `linear-gradient(rgb(10 16 32 / .45), rgb(10 16 32 / .94) 75%), url(${art})` }}>
        {leaders.map((r) => <button key={r.user_id} type="button" onClick={() => setDetail(r.user_id)} className="grid grid-cols-1 justify-items-center py-1">
          <span className="relative grid size-32 place-items-center"><Laurel /><span className="rounded-full ring-2 ring-[var(--gold)]"><Avatar name={person(r.user_id).display_name} src={photo(r.user_id)} size="size-20 text-2xl" /></span></span>
          <span className="serif mt-3 w-full truncate text-xl">{person(r.user_id).display_name}</span>
          <span className="mt-1 text-xs text-white/70">{handle(r.user_id)}</span>
          <span className="serif mt-4 mb-3 text-5xl leading-none">{r.score}%</span>
          <Line score={drawn ? r.score : 0} color="var(--gold)" />
          <span className="mt-3 text-xs text-white/70">{meta(r)}</span>
        </button>)}
      </div>}
      <ol className="grid grid-cols-1 gap-2">{top.map(row)}</ol>
      {rows.length > 3 && <button type="button" className="h-12 w-full btn btn-secondary" onClick={() => setAll(true)}>See all {rows.length} standings</button>}
      <Sheet open={all} onClose={() => setAll(false)} title="All standings" size="auto"><ol className="grid grid-cols-1 gap-2 pb-4">{rows.map(row)}</ol></Sheet>
      <Sheet open={!!open} onClose={() => setDetail(null)} title={open ? person(open.user_id).display_name : ''} size="auto">
        {open && <div className="grid grid-cols-1 gap-3 pb-4">
          {open.user_id !== uid && !league.ended_on && today >= league.starts_on && left > 0 && (cheers.some((c) => c.from_user === uid && c.to_user === open.user_id && c.day === localDay())
            ? <p className="rounded-card bg-tint px-4 py-3 text-center text-sm">You cheered today. Come back tomorrow.</p>
            : <div role="group" aria-label="Send a cheer" className="grid grid-cols-2 gap-2">{(Object.keys(CHEERS) as Cheer['reaction'][]).map((k) => <button key={k} type="button" disabled={sending} className="h-12 btn btn-secondary" onClick={() => void cheer(open.user_id, k)}>{CHEERS[k]}</button>)}</div>)}
          <p><strong>{open.completed}</strong> of <strong>{open.counted}</strong> habits counted.</p>
          {open.rounds.map((w) => {
            const missed = today > lastDay({ starts_on: league.starts_on, weeks: w.round }) ? Math.max(0, (w.needed ?? league.min_active) - w.active_days) : 0
            return <p key={w.round} className="flex justify-between gap-3 rounded-card bg-tint px-4 py-3 text-sm"><span>Week {w.round} · {w.updated_at ? `${w.active_days} active days${missed ? `, ${missed} missed` : ''}` : 'never sent'}</span><strong>{percent(w.completed, w.counted)}%</strong></p>
          })}
          <p className="text-xs leading-5 text-muted">Each scheduled day counts at least 10 habits. Missed active days and weeks never sent count as zero.{open.updated ? ` Updated ${new Date(open.updated).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.` : ''}</p>
        </div>}
      </Sheet>
    </section>
  )
}
