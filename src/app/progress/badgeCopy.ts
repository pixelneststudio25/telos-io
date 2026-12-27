import type { BadgeId } from '../../domain/badges'
import type { IconName } from '../../icons'
import type { CardKind } from '../../lib/shareCard'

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
export const badgeArt: Record<BadgeId, CardKind> = {
  'first-perfect-day': 'first-day', 'first-perfect-week': 'first-week', 'streak-7': 'streak-7', 'streak-30': 'streak-30', 'streak-100': 'streak-100', 'first-season': 'season', 'first-challenge': 'challenge',
}
export const badgesTitle = 'Badges'
export const nextLabel = 'Next'

/** The sheet that celebrates a new badge. */
export const ceremony = {
  title: 'New badge',
  kicker: 'You earned',
  also: 'Also earned',
  done: 'Nice',
  share: 'Share this',
  seeAll: 'See all badges',
  cardKicker: 'New badge',
  cardNote: 'Couldn’t make the card here.',
  saved: 'Saved to your downloads.',
  shareFailed: 'Couldn’t share or save.',
}

/** The level card on Progress and the level-up pill. */
export const levelCopy = {
  title: 'Level',
  label: 'Level',
  toNext: (into: number, needed: number, next: number) => `${into} of ${needed} to level ${next}`,
  note: 'Every completed habit counts. Skips and Shields don’t.',
  reached: (n: number) => `You reached level ${n}`,
}
