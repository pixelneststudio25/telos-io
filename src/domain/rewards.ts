import { BADGE_ORDER, derivedBadges, type BadgeId } from './badges'
import type { Ctx } from './schedule'
import { makeCtx } from './today'
import { levelFor, totalCompletions } from './level'
import type { Data, DateKey, RewardMarks } from './types'

export { displayLevel, levelFor, levelProgress, levelThreshold, levelView, totalCompletions, type LevelProgress, type LevelView } from './level'

/**
 * Pass 9, batch R1. Pure rules for levels and for "what has the person not been shown yet".
 *
 * Badges and the level are derived from the data on every read, exactly as before. The only thing stored is what the
 * person has already been shown (`Settings.rewards`), so a ceremony fires once and survives a reload, a restore and, later, sync.
 *
 * Level: one step for every `5 * n * (n + 1)` completed habit-days in all (10, 30, 60, 100, 150, ...). Level 0 is the
 * starting state and is never shown or celebrated.
 */

/** What the person has been shown, as of now: every badge already earned, and the current level. */
export function seedRewards(data: Data, today: DateKey, ctx: Ctx = makeCtx(data)): RewardMarks {
  return { badgesSeen: derivedBadges(data, today, ctx).earned.map((b) => b.id), levelSeen: levelFor(totalCompletions(data)) }
}

/**
 * Gives data that has never had markers (an account from before Pass 9, a backup from before it, or a fresh start) the
 * markers for everything it already holds, so nobody is shown a flood of old ceremonies. Data that has markers is returned as it is.
 * It never throws: if the check fails the markers stay absent, and with no markers nothing is ever pending.
 */
export function withSeededRewards(data: Data, today: DateKey): Data {
  if (data.settings.rewards) return data
  try { return { ...data, settings: { ...data.settings, rewards: seedRewards(data, today) } } } catch { return data }
}

export interface PendingRewards {
  /** Badges earned and not yet shown, in the fixed badge order. */
  badges: BadgeId[]
  /** The level reached, when it is above the last one shown. */
  level: number | null
}

const NONE: PendingRewards = { badges: [], level: null }

/** Badges whose moment already has its own sheet: the challenge close-out opens by itself and marks this one seen. */
export const OWNED_ELSEWHERE: readonly BadgeId[] = ['first-challenge']

export interface CeremonyPlan {
  /** Badges to celebrate in one sheet, in the fixed badge order. */
  show: BadgeId[]
  /** Badges to mark as seen without any ceremony (Quiet reward style). */
  silent: BadgeId[]
  /** The badge the sheet leads with: the latest one in the badge order. */
  headline: BadgeId | null
  /** The others, listed under the headline. */
  also: BadgeId[]
}

/** What to do with the badges that are pending. Quiet never shows anything; everyone else gets one sheet for all of them. */
export function ceremonyPlan(pending: PendingRewards, reward: 'quiet' | 'balanced' | 'full'): CeremonyPlan {
  const ids = BADGE_ORDER.filter((id) => pending.badges.includes(id) && !OWNED_ELSEWHERE.includes(id))
  if (reward === 'quiet') return { show: [], silent: ids, headline: null, also: [] }
  return { show: ids, silent: [], headline: ids[ids.length - 1] ?? null, also: ids.slice(0, -1) }
}

/** Without markers nothing is pending (see `withSeededRewards`). Unknown ids in the markers are ignored. */
export function pendingRewards(data: Data, today: DateKey, ctx: Ctx = makeCtx(data)): PendingRewards {
  const marks = data.settings.rewards
  if (!marks) return NONE
  const seen = new Set(marks.badgesSeen)
  const earned = new Set(derivedBadges(data, today, ctx).earned.map((b) => b.id))
  const level = levelFor(totalCompletions(data))
  return { badges: BADGE_ORDER.filter((id) => earned.has(id) && !seen.has(id)), level: level > marks.levelSeen ? level : null }
}
