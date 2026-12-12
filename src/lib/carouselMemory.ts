import type { DateKey } from '../domain/types'

/** The day the Today carousel last played its little tour, so it runs once a day and not on every visit to Today. */
export const CAROUSEL_KEY = 'telos.carouselPlayed'

export function autoplayedOn(): DateKey | null { try { return localStorage.getItem(CAROUSEL_KEY) } catch { return null } }
export function markAutoplayed(day: DateKey): void { try { localStorage.setItem(CAROUSEL_KEY, day) } catch { /* storage unavailable: it may play again, which is harmless */ } }
