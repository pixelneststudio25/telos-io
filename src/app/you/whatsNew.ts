import type { IconName } from '../../icons'

export interface WhatsNewEntry {
  /** Unique, never reused. */
  id: string
  date: string
  title: string
  points: string[]
  /** Set only for releases worth interrupting for: up to three short lines for the pop-up. */
  popup?: { icon: IconName; text: string }[]
}

/** Newest first. Plain statements of what changed for the person. */
export const WHATS_NEW: WhatsNewEntry[] = [
  { id: '2027-01-02', date: '2 January 2027', title: 'Base camp, your help space', points: ['Tap the search button on Today and ask in your own words.', 'A new Auto theme turns dark from 7 pm to 6 am.'] },
  {
    id: '2026-12-31', date: '31 December 2026', title: 'Friend leagues',
    points: [
      'A new Leagues tab: compete privately with friends.',
      'A leaderboard with streaks and weekly momentum.',
      'Win a league and share your award.',
    ],
    popup: [
      { icon: 'star', text: 'A new Leagues tab: compete privately with friends.' },
      { icon: 'sparkles', text: 'A leaderboard with streaks and weekly momentum.' },
      { icon: 'check', text: 'Win a league and share your award.' },
    ],
  },
  {
    id: '2026-12-30', date: '30 December 2026', title: 'Smoother settings',
    points: [
      'The back arrow on settings pages works again.',
      'Buttons now show when they are working.',
      'After a big update, Telos tells you what changed.',
    ],
    popup: [
      { icon: 'check', text: 'The back arrow on settings pages works again.' },
      { icon: 'clock', text: 'Buttons now show when they are working.' },
      { icon: 'sparkles', text: 'After a big update, Telos tells you what changed.' },
    ],
  },
  {
    id: '2026-12-26', date: '26 December 2026', title: 'A fresh look',
    points: [
      'Today is now a climb: each finished habit moves you up the mountain.',
      'Sheets, headers and buttons are tidier and easier to use.',
      'You has a profile card and a plain line under every setting.',
    ],
  },
  {
    id: '2026-12-05', date: '5 December 2026', title: 'The You tab',
    points: [
      'Appearance and Reward style show what you are choosing before you choose it.',
      'Pause has its own screen, with dates and a Resume button.',
      'About has How Telos works and this list.',
    ],
  },
  {
    id: 'earlier', date: 'Earlier', title: 'Progress and challenges',
    points: [
      'A twelve-week heatmap, plain-language insights and a weekly recap.',
      'Challenges of 7, 30 and 66 days, with Shields and badges.',
    ],
  },
]
