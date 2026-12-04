const PATHS = {
  today: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  habits: 'M5 5h14a2 2 0 012 2v2a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM5 13h14a2 2 0 012 2v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 012-2zM7 8l1.2 1.2L10.5 7',
  progress: 'M4 18a8 8 0 1116 0M12 18l4-5',
  you: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7',
  chevronDown: 'M6 9l6 6 6-6',
  chevronLeft: 'M15 6l-6 6 6 6',
  chevronRight: 'M9 6l6 6-6 6',
  book: 'M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h10',
  drop: 'M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z',
  leaf: 'M5 19c0-8 5-14 14-14 0 9-6 14-14 14zM5 19l7-7',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  timer: 'M12 6a7 7 0 100 14 7 7 0 000-14zM12 10v4l2 2M9 2h6',
  close: 'M6 6l12 12M18 6L6 18',
  calendar: 'M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10h16M8 3v4M16 3v4',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  bell: 'M6 17v-6a6 6 0 1112 0v6l1.5 2h-15zM10 21h4',
  moon: 'M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z',
  heart: 'M12 20s-8-4.7-8-10.2A4.3 4.3 0 0112 7.5a4.3 4.3 0 018 2.3C20 15.3 12 20 12 20z',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  pause: 'M8 5v14M16 5v14',
  archive: 'M4 5h16v4H4zM6 9v10h12V9M10 13h4',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  dumbbell: 'M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12',
  sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16v4M17 18h4',
  play: 'M8 5l11 7-11 7z',
  skip: 'M5 5l9 7-9 7zM19 5v14',
  minus: 'M5 12h14',
  info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8h.01M11 12h1v5h1',
} as const

export type IconName = keyof typeof PATHS
export const iconNames = Object.keys(PATHS) as IconName[]

/** One family: 24 px grid, 1.75 stroke, rounded caps. Grows to the full habit set in Pass 4. */
export function Icon({ name, size = 24, filled = false, title }: { name: IconName; size?: number; filled?: boolean; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} fillOpacity={filled ? 0.16 : 0}
      stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" role={title ? 'img' : undefined}
      aria-label={title} aria-hidden={title ? undefined : true}>
      <path d={PATHS[name]} />
    </svg>
  )
}
