import type { Data } from './types'

/**
 * Has this person finished (or skipped) setup? A saved flag wins. Data from before Pass 8 has no flag,
 * so anyone who already has habits or history counts as set up and never sees onboarding.
 */
export function isOnboarded(data: Data): boolean {
  if (typeof data.settings.onboarded === 'boolean') return data.settings.onboarded
  return data.habits.length > 0 || data.logs.length > 0
}
