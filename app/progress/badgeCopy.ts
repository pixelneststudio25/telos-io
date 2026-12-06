import type { BadgeId } from '../../domain/badges'
import type { IconName } from '../../icons'

/** Badge wording lives here for tone review. Earned badges say what you did, never what you lack. */
export const badgeTitle: Record<BadgeId, string> = {
  'first-perfect-day': 'First perfect day',
  'first-perfect-week': 'First perfect week',
  'streak-7': '7-day streak',
  'streak-30': '30-day streak',
  'streak-100': '100-day streak',
  'first-season': 'First Season complete',
  'first-challenge': 'First challenge complete',
}
export const badgeNote: Record<BadgeId, string> = {
  'first-perfect-day': 'Every habit done in one day.',
  'first-perfect-week': 'A full week with every habit done.',
  'streak-7': 'Seven days in a row on one habit.',
  'streak-30': 'Thirty days in a row on one habit.',
  'streak-100': 'One hundred days in a row on one habit.',
  'first-season': 'You finished a Season.',
  'first-challenge': 'You finished a challenge.',
}
export const badgeIcon: Record<BadgeId, IconName> = {
  'first-perfect-day': 'check', 'first-perfect-week': 'calendar', 'streak-7': 'flame', 'streak-30': 'flame', 'streak-100': 'flame', 'first-season': 'sprout', 'first-challenge': 'target',
}
export const badgesTitle = 'Badges'
export const nextLabel = 'Next'
