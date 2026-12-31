import { bestStreak, buildDay, makeCtx } from '../domain/today'
import { leagueRounds } from '../domain/leagueScore'
import type { Data } from '../domain/types'
import { supabase } from './authClient'
import { localDay, myLeagues } from './leagues'

export const SCORES_SENT = 'telos:scores'

/** Sends my totals for every open round. Only numbers leave the device. */
export async function sendScores(data: Data): Promise<void> {
  const user = (await supabase().auth.getSession()).data.session?.user.id
  if (!user) return
  const today = localDay()
  const streak = bestStreak(buildDay(data, today, today, makeCtx(data)).rows)
  const leagues = await myLeagues()
  const { data: mine, error } = await supabase().from('league_members').select('league_id, joined_on').eq('user_id', user)
  if (error) throw error
  for (const league of leagues) {
    const joined = mine.find((m) => m.league_id === league.id)?.joined_on as string | undefined
    if (!joined) continue
    await supabase().from('league_members').update({ streak }).eq('league_id', league.id).eq('user_id', user)
    const rows = leagueRounds(data, league, joined, today).map((r) => ({ ...r, league_id: league.id, user_id: user, updated_at: new Date().toISOString() }))
    // A round the server has already closed is refused; the others still go through.
    for (const row of rows) await supabase().from('league_weeks').upsert(row)
  }
  window.dispatchEvent(new Event(SCORES_SENT))
}
