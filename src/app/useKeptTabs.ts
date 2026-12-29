import { useState } from 'react'

/**
 * Which tabs stay built. A tab is kept only if it was left on its main screen, so a hidden tab never holds a
 * Back step. A tab opened with a particular destination (`fresh`) is rebuilt, so it reads that destination.
 */
export function useKeptTabs<T extends string>(tab: T, onSubpage: boolean, fresh: boolean) {
  const [state, setState] = useState(() => ({ tab, kept: [tab] as T[], gen: {} as Partial<Record<T, number>> }))
  if (state.tab === tab) return state
  const kept = state.kept.filter((t) => !(t === state.tab && onSubpage))
  const gen = fresh && kept.includes(tab) ? { ...state.gen, [tab]: (state.gen[tab] ?? 0) + 1 } : state.gen
  const next = { tab, kept: kept.includes(tab) ? kept : [...kept, tab], gen }
  setState(next) // adjusted during render, so the old tab is never drawn in between
  return next
}
