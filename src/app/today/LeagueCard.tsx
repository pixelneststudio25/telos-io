import { useEffect, useState } from 'react'
import { Icon } from '../../icons'
import { standings, type WeekRow } from '../../domain/leagueScore'
import { addDays } from '../../domain/dates'
import { useAccount } from '../../lib/account'
import { supabase } from '../../lib/authClient'
import { openLeagues } from '../../lib/invite'
import { localDay, members, myLeagues } from '../../lib/leagues'
import { SCORES_SENT } from '../../lib/leagueSync'

const CACHE = 'telos.leaguecard'
type Card = { uid: string; name: string; end: string; rank: number | null; score: number; more: number }

const read = (uid: string): Card | null => {
  try { const c = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as Card | null; return c?.uid === uid && c.end > localDay() ? c : null } catch { return null }
}
const write = (c: Card | null) => { try { if (c) localStorage.setItem(CACHE, JSON.stringify(c)); else localStorage.removeItem(CACHE) } catch { /* storage unavailable */ } }

/** The running league that finishes soonest: rank, score and days left. */
async function fetchCard(uid: string): Promise<Card | null> {
  const today = localDay()
  const running = (await myLeagues())
    .map((l) => ({ ...l, end: addDays(l.starts_on, l.weeks * 7) }))
    .filter((l) => !l.ended_on && l.starts_on <= today && today < l.end)
    .sort((a, b) => a.end.localeCompare(b.end))
  const league = running[0]
  if (!league) return null
  const [people, weeks] = await Promise.all([members(league.id), supabase().from('league_weeks').select('*').eq('league_id', league.id)])
  if (weeks.error) throw weeks.error
  const mine = standings(people.map((p) => p.user_id), weeks.data as WeekRow[], { ...league, today, joined: Object.fromEntries(people.map((p) => [p.user_id, p.joined_on])) }).find((r) => r.user_id === uid)
  // No ranking until there are two members.
  return { uid, name: league.name, end: league.end, rank: people.length > 1 && mine ? mine.rank : null, score: mine?.score ?? 0, more: running.length - 1 }
}

export function LeagueCard() {
  const account = useAccount()
  const uid = account?.id
  const [card, setCard] = useState<Card | null>(null)
  useEffect(() => {
    if (!uid) return
    let live = true
    setCard(read(uid))
    const load = () => void fetchCard(uid).then((c) => { write(c); if (live) setCard(c) }).catch(() => {})
    load()
    window.addEventListener(SCORES_SENT, load)
    return () => { live = false; window.removeEventListener(SCORES_SENT, load) }
  }, [uid])

  if (!uid || !card || card.uid !== uid) return null
  const left = Math.round((Date.parse(card.end) - Date.parse(localDay())) / 864e5)
  return (
    <button type="button" onClick={openLeagues} className="flex min-h-16 w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left">
      <span className="serif w-10 shrink-0 text-center text-2xl text-[var(--gold)]">{card.rank ? `#${card.rank}` : <Icon name="star" />}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{card.name}</span>
        <span className="block text-sm text-muted">{left === 1 ? 'Last day' : `${left} days left`}{card.rank ? '' : ' · waiting for friends'}{card.more ? ` · ${card.more} more` : ''}</span>
      </span>
      <span className="serif text-2xl">{card.score}%</span>
      <Icon name="chevronRight" size={17} />
    </button>
  )
}
