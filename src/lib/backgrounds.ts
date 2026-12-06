import type { SeasonTheme } from '../domain/types'

/**
 * Per-tab atmospheres: two soft radial glows near the top of the screen, fading to nothing. Pure and deterministic,
 * so callers can compare strings and skip a redundant crossfade. Strength follows `--bgk` (set per theme in app.css).
 */
export type BgTab = 'today' | 'habits' | 'progress' | 'you'
export type BgHabitsView = 'habits' | 'seasons'

export interface BackgroundContext {
  tab: BgTab
  /** Local hour, 0 to 23. */
  hour: number
  habitsView?: BgHabitsView
  activeSeasonTheme?: SeasonTheme | null
}

/** One recipe for every tab. `a` is the large glow from the top right, `b` the smaller one from the top left. */
export const glow = (a: string, b: string, k1 = 34, k2 = 20): string =>
  `radial-gradient(120% 55% at 85% -8%, color-mix(in srgb, ${a} calc(${k1}% * var(--bgk)), transparent), transparent 62%),` +
  `radial-gradient(100% 50% at 0% 0%, color-mix(in srgb, ${b} calc(${k2}% * var(--bgk)), transparent), transparent 58%)`

const AC = 'var(--accent)'
const MU = 'var(--muted)'

/** Five tiny dots for Ramadan. Effectively visible only in dark mode, which is intended. */
const STARS = [
  'radial-gradient(1.5px 1.5px at 18% 9%, rgba(255,255,255,.7), transparent)',
  'radial-gradient(1px 1px at 62% 5%, rgba(255,255,255,.6), transparent)',
  'radial-gradient(1.5px 1.5px at 86% 14%, rgba(255,255,255,.7), transparent)',
  'radial-gradient(1px 1px at 38% 16%, rgba(255,255,255,.5), transparent)',
  'radial-gradient(1px 1px at 74% 22%, rgba(255,255,255,.5), transparent)',
].join(',')

export type DayPart = 'dawn' | 'day' | 'dusk' | 'night'
/** 05:00 to 09:59 dawn, 10:00 to 16:59 day, 17:00 to 19:59 dusk, otherwise night. */
export const dayPart = (hour: number): DayPart => (hour >= 5 && hour < 10 ? 'dawn' : hour >= 10 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'dusk' : 'night')

const TODAY: Record<DayPart, string> = {
  dawn: glow('#F2B66D', AC),
  day: glow(AC, '#7FD1C7'),
  dusk: glow('#E58F6B', '#7B6BC9'),
  night: glow('#5A6BD8', AC),
}

const HABITS = glow('#5B8FE0', AC)
const PROGRESS = glow('#6C7BE0', '#3FB6A8')
const YOU = glow(MU, AC, 18, 10)

const SEASONS: Record<SeasonTheme, string> = {
  ramadan: `${STARS},${glow('#5B6BD8', '#2FA59B', 38, 22)}`,
  advent: glow('#E0A83A', '#C0524F', 36, 22),
  lent: glow('#8A6FB0', '#5B6BD8'),
  fresh: glow('#4FB58C', AC),
}

/** A safe fallback for any theme value this build does not know. */
export const seasonThemeOrFresh = (t: unknown): SeasonTheme => (t === 'ramadan' || t === 'advent' || t === 'lent' ? t : 'fresh')

/** Returns a CSS `background` layer list, with no trailing colour. */
export function getBackground(ctx: BackgroundContext): string {
  switch (ctx.tab) {
    case 'today': return TODAY[dayPart(ctx.hour)]
    case 'habits': return ctx.habitsView === 'seasons' && ctx.activeSeasonTheme ? SEASONS[seasonThemeOrFresh(ctx.activeSeasonTheme)] : HABITS
    case 'progress': return PROGRESS
    case 'you': return YOU
  }
}
