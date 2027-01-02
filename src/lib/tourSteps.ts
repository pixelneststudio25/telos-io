export type TourScreen = 'today' | 'habits' | 'progress' | 'leagues' | 'you'
export interface TourStep { screen: TourScreen; anchor: string; title: string; body: string; /** Offers the practice habit. */ practice?: boolean }

/** The first launch: three steps, all on Today, so nobody is moved between tabs. */
export const FIRST_TOUR: readonly TourStep[] = [
  { screen: 'today', anchor: 'tab-today', title: 'Your day starts here', body: 'Your habits wait on Today. Tap a circle when one is done.', practice: true },
  { screen: 'today', anchor: 'add', title: 'Add anything', body: 'Habits, counts, timers, checklists and one-off tasks.' },
  { screen: 'today', anchor: 'search', title: 'Lost? Ask Base camp', body: 'Search in your own words, any time.' },
]

/** One tip per tab, shown when the person opens it and the control is there. */
export const TIPS: Partial<Record<TourScreen, TourStep>> = {
  habits: { screen: 'habits', anchor: 'select', title: 'Organise your habits', body: 'Use this menu to act on several habits at once.', practice: true },
  progress: { screen: 'progress', anchor: 'challenges', title: 'Take a challenge', body: 'Pick daily habits and a length, and see it through.' },
  leagues: { screen: 'leagues', anchor: 'tab-leagues', title: 'Climb with friends', body: 'Create a private league and share the link.' },
  you: { screen: 'you', anchor: 'reminders', title: 'Reminders', body: 'Choose when Telos nudges you.' },
}
