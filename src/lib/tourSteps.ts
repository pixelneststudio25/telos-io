export type TourScreen = 'today' | 'habits' | 'progress' | 'leagues' | 'you'
export interface TourStep { screen: TourScreen; anchor: string; title: string; body: string; /** Offers the practice habit. */ practice?: boolean }

const ALL: readonly TourStep[] = [
  { screen: 'today', anchor: 'tab-today', title: 'Your day starts here', body: 'Your habits wait on Today. Tap a circle when one is done.', practice: true },
  { screen: 'today', anchor: 'add', title: 'Add anything', body: 'Habits, counts, timers, checklists and one-off tasks.' },
  { screen: 'habits', anchor: 'tab-habits', title: 'All your habits', body: 'Edit, archive or group them into Seasons.', practice: true },
  { screen: 'progress', anchor: 'tab-progress', title: 'See your climb', body: 'Streaks, badges and challenges.' },
  { screen: 'leagues', anchor: 'tab-leagues', title: 'Climb with friends', body: 'Create a private league and share the link.' },
  { screen: 'you', anchor: 'reminders', title: 'Reminders', body: 'Choose when Telos nudges you.' },
  { screen: 'today', anchor: 'theme', title: 'Make it yours', body: 'Tap your picture for the theme, sound and your account.' },
  { screen: 'today', anchor: 'search', title: 'Lost? Ask Base camp', body: 'Search in your own words, any time.' },
]
export const tourSteps = (leagues: boolean): readonly TourStep[] => (leagues ? ALL : ALL.filter((s) => s.screen !== 'leagues'))
