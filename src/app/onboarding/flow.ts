import { AREAS, MAX_STARTERS, STARTERS, type AreaId, type StarterPick } from '../../domain/starters'
import type { TimeOfDay } from '../../domain/types'

export type StepId = 'welcome' | 'areas' | 'starters' | 'times' | 'name' | 'intention' | 'ready'
export type FlowMode = 'first' | 'replay'

export interface Pick { id: string; timeOfDay: TimeOfDay }
export interface Draft { areas: AreaId[]; picks: Pick[]; name: string; intention: string }

export const NAME_MAX = 40
export const INTENTION_MAX = 120
export const DRAFT_KEY = 'telos.onboardingDraft'
export const TIMES: readonly TimeOfDay[] = ['morning', 'afternoon', 'evening', 'anytime']

export const emptyDraft = (): Draft => ({ areas: [], picks: [], name: '', intention: '' })

/** The steps in order. Starters only appear once at least one area is chosen. Replay starts at Areas. */
export function stepsFor(draft: Draft, mode: FlowMode): StepId[] {
  const steps: StepId[] = mode === 'first' ? ['welcome', 'areas'] : ['areas']
  if (draft.areas.length > 0) steps.push('starters')
  if (draft.picks.length > 0) steps.push('times')
  steps.push('name', 'intention', 'ready')
  return steps
}

/** "Step 2 of 4" counts every step except Welcome. Welcome has no number. */
export function stepNumbers(steps: StepId[], step: StepId): { n: number; total: number } | null {
  const numbered: StepId[] = steps.filter((s) => s !== 'welcome' && s !== 'ready')
  const i = numbered.indexOf(step)
  return i === -1 ? null : { n: i + 1, total: numbered.length }
}

export function toggleArea(d: Draft, id: AreaId): Draft {
  if (d.areas.includes(id)) {
    const dropped = new Set(STARTERS.filter((s) => s.area === id).map((s) => s.id))
    return { ...d, areas: d.areas.filter((a) => a !== id), picks: d.picks.filter((p) => !dropped.has(p.id)) }
  }
  return { ...d, areas: [...d.areas, id] }
}

/** Adds a starter (Anytime) or removes it. Adding past the cap changes nothing. */
export function togglePick(d: Draft, id: string): Draft {
  if (d.picks.some((p) => p.id === id)) return { ...d, picks: d.picks.filter((p) => p.id !== id) }
  if (d.picks.length >= MAX_STARTERS || !STARTERS.some((s) => s.id === id)) return d
  return { ...d, picks: [...d.picks, { id, timeOfDay: 'anytime' }] }
}

export const setPickTime = (d: Draft, id: string, timeOfDay: TimeOfDay): Draft =>
  ({ ...d, picks: d.picks.map((p) => (p.id === id ? { ...p, timeOfDay } : p)) })

/** The picks as habits-to-be, in the order they were chosen. */
export function toStarterPicks(d: Draft): StarterPick[] {
  const out: StarterPick[] = []
  for (const p of d.picks) {
    const starter = STARTERS.find((s) => s.id === p.id)
    if (starter) out.push({ starter, timeOfDay: p.timeOfDay })
  }
  return out
}

/** What is saved so an interrupted setup can carry on. Only the person's own choices, no step. */
export const serializeDraft = (d: Draft, step: StepId): string => JSON.stringify({ v: 1, step, ...d })

const isTime = (x: unknown): x is TimeOfDay => typeof x === 'string' && (TIMES as readonly string[]).includes(x)
const STEP_IDS: readonly StepId[] = ['welcome', 'areas', 'starters', 'times', 'name', 'intention', 'ready']

/** Reads a saved draft defensively. Anything unknown or malformed is dropped, never thrown. */
export function parseDraft(text: string | null): { draft: Draft; step: StepId } | null {
  if (!text) return null
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return null }
  if (typeof raw !== 'object' || raw === null) return null
  const o = raw as Record<string, unknown>
  if (o.v !== 1) return null
  const areaIds = new Set<string>(AREAS.map((a) => a.id))
  const areas = Array.isArray(o.areas) ? [...new Set(o.areas.filter((a): a is AreaId => typeof a === 'string' && areaIds.has(a)))] : []
  const known = new Set(STARTERS.filter((s) => areas.includes(s.area)).map((s) => s.id))
  const seen = new Set<string>()
  const picks: Pick[] = []
  if (Array.isArray(o.picks)) {
    for (const p of o.picks) {
      if (typeof p !== 'object' || p === null) continue
      const { id, timeOfDay } = p as Record<string, unknown>
      if (typeof id !== 'string' || !known.has(id) || seen.has(id) || picks.length >= MAX_STARTERS) continue
      seen.add(id)
      picks.push({ id, timeOfDay: isTime(timeOfDay) ? timeOfDay : 'anytime' })
    }
  }
  const draft: Draft = {
    areas, picks,
    name: typeof o.name === 'string' ? o.name.slice(0, NAME_MAX) : '',
    intention: typeof o.intention === 'string' ? o.intention.slice(0, INTENTION_MAX) : '',
  }
  const step = STEP_IDS.find((s) => s === o.step) ?? 'welcome'
  return { draft, step }
}
