import { FIRST_HINT } from '../../lib/firstRun'

/**
 * Every word of onboarding, in one file, for review before it is built into screens (P8.1).
 * Rules: plain words, no exclamation marks, no "Oops", one verb on each button.
 */
export const ONBOARDING_COPY = {
  welcome: {
    title: 'Welcome to Telos',
    body: 'Small habits, counted honestly. Setup takes about a minute.',
    start: 'Get started',
    restore: 'I have a backup',
    restoreHint: 'Bring your habits from another phone.',
  },
  areas: {
    title: 'What do you want to work on?',
    body: 'Pick any that matter to you. You can change everything later.',
    next: 'Continue',
    blank: 'Start blank',
    blankHint: 'Skip the ideas and add your own.',
  },
  starters: {
    title: 'Pick a few to begin',
    body: 'Start small. Up to five.',
    limit: 'That’s five. Remove one to pick another.',
    when: 'When?',
    times: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', anytime: 'Anytime' },
    next: 'Continue',
    skip: 'Skip for now',
  },
  name: {
    title: 'What should we call you?',
    body: 'Your first name appears in your greeting and on your avatar. It stays on this phone.',
    label: 'Your name',
    next: 'Continue',
    skip: 'Skip for now',
  },
  intention: {
    title: 'What are you building toward?',
    body: 'One line, just for you. You’ll see it now and then on Today.',
    label: 'Your intention',
    placeholder: 'For example: be steadier, every day',
    finish: 'Start Telos',
    skip: 'Skip for now',
  },
  hint: FIRST_HINT,
  error: {
    title: 'Couldn’t save your setup',
    body: 'Nothing was changed. Try again.',
    retry: 'Try again',
  },
  steps: (n: number, total: number) => `Step ${n} of ${total}`,
  // Shown once on You when the name was skipped.
  namePrompt: { title: 'Add your name', body: 'Your avatar shows your initial instead of a T.', action: 'Add name' },
} as const
