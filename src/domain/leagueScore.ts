import { addDays } from './dates'
import { buildDay, makeCtx } from './today'
import type { Data, DateKey } from './types'

export const DAILY_FLOOR = 10
export interface RoundScore { round: number; completed: number; counted: number; active_days: number; needed?: number | null }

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
    out.push({ round, completed, counted: counted + missed * DAILY_FLOOR, active_days: active, needed: Math.min(league.min_active, possible) })
  }
  return out
}

export const percent = (completed: number, counted: number) => (counted ? Math.round((completed / counted) * 100) : 0)

export interface WeekRow extends RoundScore { user_id: string; updated_at: string }
export interface Standing { user_id: string; rank: number; score: number; completed: number; counted: number; change: number | null; updated: string | null; rounds: WeekRow[] }

/** Best score first; more habits done breaks a tie; still equal shares the place. */
export interface Season { starts_on: DateKey; weeks: number; min_active: number; ended_on: DateKey | null; joined: Record<string, DateKey | undefined>; today: DateKey }

/** A closed week that was never sent counts as nothing done against that week's minimum. */
function missedWeeks(user: string, sent: WeekRow[], s: Season): WeekRow[] {
  const out: WeekRow[] = []
  for (let round = 1; round <= s.weeks; round++) {
    const first = addDays(s.starts_on, 7 * (round - 1))
    const last = addDays(first, 6)
    if (s.today <= addDays(last, 2) || sent.some((w) => w.round === round) || (s.ended_on && first > s.ended_on)) continue
    let days = 0
    for (let d = first; d <= last; d = addDays(d, 1)) if (d >= (s.joined[user] ?? s.starts_on) && !(s.ended_on && d > s.ended_on)) days++
    if (days) out.push({ user_id: user, round, completed: 0, counted: Math.min(s.min_active, days) * DAILY_FLOOR, active_days: 0, updated_at: '' })
  }
  return out
}

export function standings(members: string[], weeks: WeekRow[], season?: Season): Standing[] {
  const rows = members.map((user_id) => {
    const sent = weeks.filter((w) => w.user_id === user_id)
    const rounds = [...sent, ...(season ? missedWeeks(user_id, sent, season) : [])].sort((a, b) => a.round - b.round)
    const completed = rounds.reduce((n, w) => n + w.completed, 0)
    const counted = rounds.reduce((n, w) => n + w.counted, 0)
    // Momentum compares finished weeks only.
    const done = season ? rounds.filter((w) => season.today > addDays(season.starts_on, 7 * w.round - 1)) : rounds
    const [prev, last] = [done.at(-2), done.at(-1)]
    return {
      user_id, rank: 0, completed, counted, rounds, score: percent(completed, counted),
      change: prev && last ? percent(last.completed, last.counted) - percent(prev.completed, prev.counted) : null,
      updated: sent.map((w) => w.updated_at).sort().at(-1) ?? null,
    }
  }).sort((a, b) => b.score - a.score || b.completed - a.completed)
  rows.forEach((r, i) => { const above = rows[i - 1]; r.rank = above && above.score === r.score && above.completed === r.completed ? above.rank : i + 1 })
  return rows
}
