import { useEffect, useState } from 'react'
import { standings, type WeekRow } from '../../domain/leagueScore'
import { addDays } from '../../domain/dates'
import { useAccount } from '../../lib/account'
import { supabase } from '../../lib/authClient'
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

/** The league to show on Today, or null. Starts from the last answer, so the tile does not pop in late. */
export function useLeagueGlance(): Card | null {
  const uid = useAccount()?.id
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
  return card && card.uid === uid ? card : null
}
