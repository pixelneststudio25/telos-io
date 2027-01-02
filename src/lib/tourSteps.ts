import type { TourState, TourStepId } from './tour'

/** The six marks and their words. Loaded with the tour overlay, not with the first screen. */
export type TourScreen = 'today' | 'habits' | 'progress' | 'you'

export interface TourStep {
  id: TourStepId
  /** The tab this mark belongs to. It shows only on the person's own first visit there. */
  screen: TourScreen
  title: string
  body: string
  /** 'signal': the app tells the tour the action happened. 'click': tapping the highlighted control is the action. */
  by: 'signal' | 'click'
  /** Shown only once this step is done (the two Today marks follow each other). */
  after?: TourStepId
}

export const TOUR_STEPS: readonly TourStep[] = [
  { id: 'complete', screen: 'today', by: 'signal', title: 'Tap the circle', body: 'When a habit is done, tap its circle. That’s your first win.' },
  { id: 'add', screen: 'today', by: 'signal', after: 'complete', title: 'Add anything else', body: 'Tap + for counts, timers and checklists too.' },
  { id: 'theme', screen: 'today', by: 'click', after: 'add', title: 'Make it yours', body: 'Tap your picture for light or dark, reminders, sound and your account.' },
  { id: 'plan', screen: 'today', by: 'click', after: 'theme', title: 'Plan ahead', body: 'One-off tasks go here, up to a year ahead, with reminders. Upcoming shows them all.' },
  { id: 'select', screen: 'habits', by: 'click', title: 'Change several at once', body: 'Open this menu and tap Select to pause or archive several habits.' },
  { id: 'challenges', screen: 'progress', by: 'click', title: 'Try a challenge', body: 'Pick habits to do every day. One miss ends the run.' },
  { id: 'reminders', screen: 'you', by: 'click', title: 'Set your reminders', body: 'Choose when Telos nudges you, and back up your data here.' },
]

/** The step to show on this screen right now, or null. Steps never run out of order on Today. */
export function nextTourStep(state: TourState, screen: TourScreen): TourStep | null {
  if (!state.active) return null
  return TOUR_STEPS.find((s) => s.screen === screen && !state.done.includes(s.id) && (!s.after || state.done.includes(s.after))) ?? null
}

/** 1-based position, for "1 of 5". */
export const tourPosition = (id: TourStepId): number => TOUR_STEPS.findIndex((s) => s.id === id) + 1
