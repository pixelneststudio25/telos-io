import { useCallback, useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { percent, standings, type WeekRow } from '../../domain/leagueScore'
import { supabase } from '../../lib/authClient'
import { SCORES_SENT } from '../../lib/leagueSync'
import type { Member } from '../../lib/leagues'
import { Avatar } from './ProfileEditor'

type Face = { handle: string; photo: string | null }
const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000))
  return mins < 2 ? 'just now' : mins < 60 ? `${mins}m ago` : mins < 1440 ? `${Math.round(mins / 60)}h ago` : `${Math.round(mins / 1440)}d ago`
}
const PLACE = ['var(--gold)', '#aeb8c8', '#b9835a']

export function Standings({ league, people, faces, uid }: { league: string; people: Member[]; faces: Record<string, Face>; uid: string }) {
  const [weeks, setWeeks] = useState<WeekRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [why, setWhy] = useState(false)
  const load = useCallback(async () => {
    const { data, error } = await supabase().from('league_weeks').select('*').eq('league_id', league)
    setFailed(!!error)
    if (!error) setWeeks(data as WeekRow[])
  }, [league])
  useEffect(() => {
    void load()
    window.addEventListener(SCORES_SENT, load)
    return () => window.removeEventListener(SCORES_SENT, load)
  }, [load])

  if (failed) return <div role="alert" className="grid gap-2 rounded-card bg-surface p-4 text-center"><p>Couldn’t load the standings.</p><button type="button" className="h-12 btn btn-secondary" onClick={() => void load()}>Try again</button></div>
  if (!weeks || !people.length) return <div role="status" aria-label="Loading standings" className="grid gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-card bg-tint motion-reduce:animate-none" />)}</div>
  if (people.length < 2) return <p className="rounded-card bg-surface p-4 text-center text-sm text-muted">Ranking starts when a second person joins.</p>
  if (!weeks.length) return <p className="rounded-card bg-surface p-4 text-center text-sm text-muted">No scores yet. They appear once the league starts and members open Telos.</p>

  const all = standings(people.map((p) => p.user_id), weeks)
  const shown = all.filter((r, i) => i < 3 || r.user_id === uid)
  const mine = all.find((r) => r.user_id === uid)
  return (
    <section aria-label="Standings">
      <h2 className="mb-2 px-1 text-[13px] font-semibold text-muted">Standings</h2>
      <ol className="grid gap-2">{shown.map((r) => {
        const person = people.find((p) => p.user_id === r.user_id)!
        const face = faces[r.user_id]
        const you = r.user_id === uid
        return <li key={r.user_id}><button type="button" disabled={!you} onClick={() => setWhy(true)} className={`flex min-h-16 w-full items-center gap-3 rounded-card bg-surface px-3 text-left ${you ? 'ring-1 ring-[var(--gold)]' : ''}`}>
          <span className="serif w-6 text-center text-xl" style={{ color: PLACE[r.rank - 1] }}>{r.rank}</span>
          <Avatar name={person.display_name} src={face?.photo ?? person.avatar_url} />
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{person.display_name}</span><span className="block truncate text-xs text-muted">{face ? `@${face.handle} · ` : ''}{r.updated ? `updated ${ago(r.updated)}` : 'no score yet'}{you ? ' · why this score?' : ''}</span></span>
          <span className="text-right"><span className="serif block text-2xl">{r.score}%</span>{r.change !== null && <span className="text-xs text-muted">{r.change >= 0 ? '▲' : '▼'} {Math.abs(r.change)}</span>}</span>
        </button></li>
      })}</ol>
      <Sheet open={why} onClose={() => setWhy(false)} title="Why this score" size="auto">
        <div className="grid gap-3 pb-4">
          <p>You’ve completed <strong>{mine?.completed ?? 0}</strong> of <strong>{mine?.counted ?? 0}</strong> habits counted.</p>
          {mine?.rounds.map((w) => <p key={w.round} className="flex justify-between rounded-card bg-tint px-4 py-3 text-sm"><span>Week {w.round} · {w.active_days} active days</span><strong>{percent(w.completed, w.counted)}%</strong></p>)}
          <p className="text-xs leading-5 text-muted">Each scheduled day counts at least 10 habits. An active day you can no longer make up counts as 0 of 10. Paused and Shielded days are left out.</p>
        </div>
      </Sheet>
    </section>
  )
}
