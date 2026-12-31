import { addDays } from './dates'
import { buildDay, makeCtx } from './today'
import type { Data, DateKey } from './types'

export const DAILY_FLOOR = 10
export interface RoundScore { round: number; completed: number; counted: number; active_days: number }

/** Every round that can still be written: started, and no more than two days past its end. */
export function leagueRounds(data: Data, league: { starts_on: DateKey; weeks: number; min_active: number; ended_on: DateKey | null }, joinedOn: DateKey, today: DateKey): RoundScore[] {
  const ctx = makeCtx(data)
  const out: RoundScore[] = []
  for (let round = 1; round <= league.weeks; round++) {
    const first = addDays(league.starts_on, 7 * (round - 1))
    const last = addDays(first, 6)
    if (first > today || today > addDays(last, 2) || (league.ended_on && first > league.ended_on)) continue
    let completed = 0, counted = 0, active = 0, possible = 0, ahead = 0
    for (let day = first; day <= last; day = addDays(day, 1)) {
      if (day < joinedOn || (league.ended_on && day > league.ended_on)) continue
      const view = buildDay(data, day, today, ctx)
      // Paused days, and days where everything was Shielded, neither count nor are owed.
      if (view.paused || (view.total === 0 && view.rows.some((r) => r.state === 'shielded'))) continue
      possible++
      if (day > today) { ahead++; continue }
      if (view.total === 0) { if (day === today) ahead++; continue }
      active++
      completed += view.done
      counted += Math.max(view.total, DAILY_FLOOR)
    }
    // A missing active day is charged only once it can no longer be made up.
    const missed = Math.max(0, Math.min(league.min_active, possible) - active - ahead)
    out.push({ round, completed, counted: counted + missed * DAILY_FLOOR, active_days: active })
  }
  return out
}

export const percent = (completed: number, counted: number) => (counted ? Math.round((completed / counted) * 100) : 0)

export interface WeekRow extends RoundScore { user_id: string; updated_at: string }
export interface Standing { user_id: string; rank: number; score: number; completed: number; counted: number; change: number | null; updated: string | null; rounds: WeekRow[] }

/** Best score first; more habits done breaks a tie; still equal shares the place. */
export function standings(members: string[], weeks: WeekRow[]): Standing[] {
  const rows = members.map((user_id) => {
    const rounds = weeks.filter((w) => w.user_id === user_id).sort((a, b) => a.round - b.round)
    const completed = rounds.reduce((n, w) => n + w.completed, 0)
    const counted = rounds.reduce((n, w) => n + w.counted, 0)
    const [prev, last] = [rounds.at(-2), rounds.at(-1)]
    return {
      user_id, rank: 0, completed, counted, rounds, score: percent(completed, counted),
      change: prev && last ? percent(last.completed, last.counted) - percent(prev.completed, prev.counted) : null,
      updated: rounds.map((w) => w.updated_at).sort().at(-1) ?? null,
    }
  }).sort((a, b) => b.score - a.score || b.completed - a.completed)
  rows.forEach((r, i) => { const above = rows[i - 1]; r.rank = above && above.score === r.score && above.completed === r.completed ? above.rank : i + 1 })
  return rows
}
