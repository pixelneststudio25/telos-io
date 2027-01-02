/**
 * The app tour's saved place. The steps and overlay load on demand (app/tour/Tour.tsx). Kept in localStorage on this
 * device and cleared by Erase (see DEVICE_KEYS). The tour only looks: it never changes data.
 */
export const TOUR_KEY = 'telos.tour'
export interface TourState { active: boolean; at: number; replay?: boolean }

const write = (s: TourState): TourState => { try { localStorage.setItem(TOUR_KEY, JSON.stringify(s)) } catch { /* storage unavailable: no tour */ } return s }

export function readTour(): TourState | null {
  try {
    const v = JSON.parse(localStorage.getItem(TOUR_KEY) ?? 'null') as Partial<TourState> | null
    if (typeof v?.active !== 'boolean') return null
    return { active: v.active, at: typeof v.at === 'number' && v.at >= 0 ? v.at : 0, ...(v.replay === true ? { replay: true } : {}) }
  } catch { return null }
}
export const tourActive = (): boolean => readTour()?.active === true
export const startTour = (opts: { replay?: boolean } = {}): TourState => write({ active: true, at: 0, ...(opts.replay ? { replay: true } : {}) })
export function clearTour(): void { try { localStorage.removeItem(TOUR_KEY) } catch { /* storage unavailable */ } }
export const goToStep = (at: number): TourState => write({ ...(readTour() ?? { active: true }), active: true, at })
export const skipTour = (): TourState => write({ ...(readTour() ?? { at: 0 }), active: false })
