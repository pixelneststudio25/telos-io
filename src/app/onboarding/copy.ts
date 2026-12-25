/**
 * Every word of onboarding, in one file, for review before it is built into screens (P8.1).
 * Rules: plain words, no exclamation marks, no "Oops", one verb on each button.
 */
export const ONBOARDING_COPY = {
  welcome: {
    title: 'What are you working toward?',
    body: 'Small habits, kept daily, take you there.',
    start: 'Get started',
    restore: 'I have a backup',
    restoreHint: 'Bring your habits from another phone.',
  },
  areas: {
    title: 'What do you want to work on?',
    body: 'You can change everything later.',
    hint: (n: number) => (n === 0 ? 'Choose one or more. Two or three is a good start.' : n === 1 ? 'Good start. You can add another, or continue.' : `${n} areas chosen. Add more or continue.`),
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
  times: { title: 'When will you do them?', body: 'A rough time is enough. Anytime works too.', next: 'Continue' },
  ready: { title: (n: string) => (n ? `You’re set, ${n}` : 'You’re set'), body: 'Here is your first day.', empty: 'Your Today starts clear. Add a habit whenever you like.', finish: 'Start Telos' },
  name: {
    title: 'What should we call you?',
    body: 'Your first name appears in your greeting and on your avatar.',
    label: 'Your name',
    next: 'Continue',
    skip: 'Skip for now',
  },
  intention: {
    title: 'Put it in one line',
    body: 'One line, just for you. You’ll see it now and then on Today.',
    label: 'Your intention',
    placeholder: 'For example: be steadier, every day',
    next: 'Continue',
    ideas: ['Be steadier, every day', 'Look after my health', 'Finish what I start', 'Make room for calm'],
    skip: 'Skip for now',
  },
  error: {
    title: 'Couldn’t save your setup',
    body: 'Nothing was changed. Try again.',
    retry: 'Try again',
  },
  steps: (n: number, total: number) => `Step ${n} of ${total}`,
  // Shown once on You when the name was skipped.
  namePrompt: { title: 'Add your name', body: 'Your avatar shows your initial instead of a T.', action: 'Add name' },
} as const
