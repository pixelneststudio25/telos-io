/**
 * The app tour: six contextual coach marks, each tied to a real control on a real screen.
 * This file is the small part the first load needs (saved progress). The steps and their words live in
 * `tourSteps.ts` and the overlay in `app/tour/Tour.tsx`; both load on demand. Progress is kept in localStorage on this device and cleared by Erase (see DEVICE_KEYS).
 *
 * No saved state means no tour: only a first-run setup (or Replay tour in About) starts one, so people who
 * already use Telos are never interrupted.
 */
export const TOUR_KEY = 'telos.tour'

export const TOUR_STEP_IDS = ['complete', 'add', 'theme', 'plan', 'select', 'challenges', 'reminders'] as const
export type TourStepId = typeof TOUR_STEP_IDS[number]

export interface TourState {
  active: boolean
  done: TourStepId[]
  /** Started on purpose from About. Such a run does not need a quiet session to begin. */
  replay?: boolean
}

const IDS = new Set<string>(TOUR_STEP_IDS)

function read(): string | null { try { return localStorage.getItem(TOUR_KEY) } catch { return null } }
function write(value: string): void { try { localStorage.setItem(TOUR_KEY, value) } catch { /* storage unavailable: the tour simply does not run */ } }

/** The saved tour, or null when there is none (never started, erased, unreadable, or storage unavailable). */
export function readTour(): TourState | null {
  const raw = read()
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as { active?: unknown; done?: unknown; replay?: unknown }
    if (typeof v?.active !== 'boolean' || !Array.isArray(v.done)) return null
    const done = [...new Set(v.done.filter((d): d is TourStepId => typeof d === 'string' && IDS.has(d)))]
    // People who finished the five-mark tour see the newer theme mark once.
    const catchUp = !v.active && !done.includes('theme') && (['complete', 'add', 'select', 'challenges', 'reminders'] as const).every((id) => done.includes(id))
    return { active: v.active || catchUp, done, ...(v.replay === true ? { replay: true } : {}) }
  } catch { return null }
}

const save = (s: TourState): TourState => { write(JSON.stringify(s)); return s }

export const tourActive = (): boolean => readTour()?.active === true

/** Starts the tour from the beginning: after first-run setup, or from Replay tour in About. */
export const startTour = (opts: { replay?: boolean } = {}): TourState => save({ active: true, done: [], ...(opts.replay ? { replay: true } : {}) })

/** Removes the saved tour (used when setup failed after it was marked). */
export function clearTour(): void { try { localStorage.removeItem(TOUR_KEY) } catch { /* storage unavailable */ } }

/** Marks one step done. When every step is done the tour ends by itself. */
export function completeTourStep(id: TourStepId): TourState {
  const cur = readTour()
  if (!cur || !cur.active) return cur ?? { active: false, done: [] }
  const done = cur.done.includes(id) ? cur.done : [...cur.done, id]
  return save({ ...cur, done, active: TOUR_STEP_IDS.some((id) => !done.includes(id)) })
}

/** "Skip tour": ends it for good. Replay tour in About starts it again. */
export function skipTour(): TourState {
  const cur = readTour() ?? { active: false, done: [] }
  return save({ ...cur, active: false, done: cur.done.includes('theme') ? cur.done : [...cur.done, 'theme'] })
}
