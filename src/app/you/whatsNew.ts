export interface WhatsNewEntry { date: string; title: string; points: string[] }

/** Newest first. Plain statements of what changed for the person. */
export const WHATS_NEW: WhatsNewEntry[] = [
  {
    date: '26 December 2026', title: 'A fresh look',
    points: [
      'Today is now a climb: each finished habit moves you up the mountain.',
      'Sheets, headers and buttons are tidier and easier to use.',
      'You has a profile card and a plain line under every setting.',
    ],
  },
  {
    date: '5 December 2026', title: 'The You tab',
    points: [
      'Appearance and Reward style show what you are choosing before you choose it.',
      'Pause has its own screen, with dates and a Resume button.',
      'About has How Telos works and this list.',
    ],
  },
  {
    date: 'Earlier', title: 'Progress and challenges',
    points: [
      'A twelve-week heatmap, plain-language insights and a weekly recap.',
      'Challenges of 7, 30 and 66 days, with Shields and badges.',
    ],
  },
]
