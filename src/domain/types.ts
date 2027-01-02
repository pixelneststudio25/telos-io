export type DateKey = string // YYYY-MM-DD, local time
export type HabitType = 'done' | 'count' | 'timer' | 'checklist'
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime'

export interface ChecklistSchedulePeriod { from: DateKey; until: DateKey; days: 'all' | number[] }

export interface ChecklistItem {
  id: string
  name: string
  /** 'all' = every day the habit runs; otherwise weekday numbers, Sunday = 0 */
  days: 'all' | number[]
  createdAt: DateKey
  /** Archiving keeps history: days before this date still include the item. */
  archivedAt?: DateKey
  /** Historical schedules keep past checklist days stable when an item is rescheduled. */
  scheduleHistory?: ChecklistSchedulePeriod[]
  scheduleUpdatedAt?: DateKey
  order: number
}

/** A habit that opens its own screen instead of simply being ticked. */
export type Ritual = 'confessions' | 'gratitude'

export interface Habit {
  ritual?: Ritual
  id: string
  name: string
  type: HabitType
  /** Weekday numbers, Sunday = 0. Used when daysMode is 'set'. */
  days: number[]
  /** 'derived' (checklists only): the habit runs on days that have at least one item. */
  daysMode: 'set' | 'derived'
  /** "N times a week": runs every day, counted per week. */
  weeklyTarget?: number
  goal: number
  minutes: number
  /** Count up or down while a timer session is active. Defaults to countdown for older data. */
  timerMode?: 'countdown' | 'stopwatch'
  items: ChecklistItem[]
  timeOfDay: TimeOfDay
  reminder?: string
  icon: string
  hue: number
  createdAt: DateKey
  archivedAt?: DateKey
  endsAt?: DateKey
  allowedMisses: 0 | 1 | 2
  trackStreak: boolean
  seasonId?: string
  intention?: string
  cue?: string
  /** When true, this habit is archived automatically after its linked Season ends. */
  archiveAtSeasonEnd?: boolean
  /** Identifies the exact archive stamp applied automatically by a Season. */
  seasonAutoArchive?: { seasonId: string; date: DateKey }
  /** Per-habit pauses. Paused days are neutral: they never break a streak. `to` is absent while paused. */
  pauses?: { from: DateKey; to?: DateKey }[]
  order: number
}

export interface Log {
  habitId: string
  date: DateKey
  done: boolean
  value?: number
  seconds?: number
  skipped?: boolean
  /** Checked checklist item ids. */
  items?: string[]
  /** Hour (0-23) a habit was snoozed to today. Moves it later in the day; cleared by Undo. */
  snoozedTo?: number
}

export interface Season {
  id: string
  name: string
  startsAt: DateKey
  endsAt: DateKey
  intention?: string
  habitIds: string[]
  /** Local date on which the user acknowledged the Season close-out. */
  closeoutSeenAt?: DateKey
  /** Set when the person ended the Season early. `endsAt` is moved to the same day. */
  endedAt?: DateKey
  /** Mood of the page background while this Season is active. Missing means 'fresh'. */
  theme?: SeasonTheme
}
export type SeasonTheme = 'ramadan' | 'advent' | 'lent' | 'fresh'

export type ChallengeLength = 7 | 30 | 66
export type ChallengeEndReason = 'missed' | 'habits-removed' | 'stopped'

/** A run of consecutive scheduled days in which every habit of the set gets done. */
export interface Challenge {
  id: string
  name: string
  length: ChallengeLength
  habitIds: string[]
  startsAt: DateKey
  intention?: string
  /** Set when the attempt ended early. */
  endedAt?: DateKey
  endReason?: ChallengeEndReason
  /** Set when the full length was reached. */
  completedAt?: DateKey
  closeoutSeenAt?: DateKey
}

/** 'HH:MM', 24-hour, local time. */
export type ClockTime = string
export interface QuietHours { from: ClockTime; to: ClockTime }

/** A one-off task for one day. It never counts towards streaks. */
export interface PlanTask { id: string; date: DateKey; title: string; time?: ClockTime; done?: boolean }

/** A set of habits the person saved from Templates. Synced and backed up with the other settings. */
/** `at` is when it was last saved or deleted; `gone` marks a deletion, so sync does not bring it back. */
export interface MyTemplate { id: string; name: string; group: string; at?: number; gone?: boolean; habits: { name: string; type: HabitType; on: boolean; days: number[]; goal?: number; minutes?: number; items?: string[]; ritual?: Ritual; time?: TimeOfDay }[] }

export interface Settings {
  templates?: MyTemplate[]
  plan?: PlanTask[]
  name: string
  weekStart: 0 | 1
  theme: 'device' | 'light' | 'dark' | 'auto'
  reward: 'quiet' | 'balanced' | 'full'
  addSide: 'left' | 'right'
  haptics: boolean
  sound: boolean
  pause?: { from: DateKey; to?: DateKey }
  /** Pass 7. Whether the person wants reminders at all. Delivery needs the browser's permission as well. */
  remindersOn: boolean
  /** One evening summary a day. */
  summaryTime: ClockTime
  /** When a task with no time reminds. 08:00 if unset. */
  taskTime?: ClockTime
  /** No notifications between these times. Off when absent. */
  quiet?: QuietHours
  /** Weekly recap, Sunday = 0. */
  recapDay: 0 | 1 | 2 | 3 | 4 | 5 | 6
  recapTime: ClockTime
  /** Optional push when a timer finishes while the app is closed. */
  timerAlert: boolean
  /** Notification text says "a habit" instead of naming it. */
  hideNames: boolean
  /** ISO timestamp of the last backup the person downloaded. */
  lastBackupAt?: string
  /** Pass 8. True once setup is finished or skipped. Absent on older data; see `isOnboarded`. */
  onboarded?: boolean
  /** Pass 8. One line: what the person is building toward. Optional. */
  intention?: string
  /** Pass 9. What the person has already been shown. Absent until seeded; see `withSeededRewards`. */
  rewards?: RewardMarks
  /** The day of the last Fresh start. Seasons that ended before it no longer count towards badges. */
  historyFrom?: DateKey
  /** Pass 17. Include Bible verses among the quotes. Off unless switched on. */
  faithQuotes?: boolean
  /** Absent until the person has answered. */
  christian?: boolean
  confessionsHidden?: string[]
  confessionsOwn?: { id: string; text: string }[]
}

/** The badges and level the person has already seen celebrated. Ids are plain strings so a newer app's badge never breaks an older one. */
export interface RewardMarks { badgesSeen: string[]; levelSeen: number }

/** A running timer. Time is kept by timestamp, so it stays correct while the app is closed. */
export interface TimerState { habitId: string; date: DateKey; startedAt: number }

export interface Note { date: DateKey; text: string }
/** A private, local-only journal entry belonging to one habit. */
export interface HabitNote { id: string; habitId: string; date: DateKey; text: string; createdAt: string; updatedAt: string; /** Soft delete (ISO). Supports Undo today and sync later. */ deletedAt?: string | null }
/** Longest reflection answer, in characters. */
export const REFLECTION_MAX = 500
/**
 * A written answer to one reflection prompt (day end, week end, challenge or Season close). Not tied to a habit.
 * `chips` are the quick-pick starters that were tapped; the answer itself is always `text`. A delete keeps the row with
 * `deletedAt` set and the words cleared, so sync can carry the delete and a backup never holds deleted text.
 */
export interface Reflection { id: string; date: DateKey; promptId: string; chips: string[]; text: string; createdAt: string; updatedAt: string; deletedAt?: string | null }
export interface Shield { habitId: string; date: DateKey }
/** A permanent delete, kept so sync (Pass 13) can carry it to other devices. Lives in its own table, never in Data. */
export interface Tombstone { id: string; kind: 'habit'; deletedAt: string }

export interface Data {
  habits: Habit[]
  logs: Log[]
  notes: Note[]
  habitNotes: HabitNote[]
  reflections: Reflection[]
  /** Scheduled tasks. Absent in data written before they existed. */
  tasks?: import('./taskSchedule').ScheduledTask[]
  seasons: Season[]
  challenges: Challenge[]
  shields: Shield[]
  settings: Settings
}

export const defaultSettings = (): Settings => ({
  name: '', weekStart: 1, theme: 'device', reward: 'balanced', addSide: 'right', haptics: true, sound: false,
  remindersOn: false, summaryTime: '20:00', recapDay: 0, recapTime: '18:00', timerAlert: false, hideNames: false,
})
export const emptyData = (): Data => ({ habits: [], logs: [], notes: [], habitNotes: [], reflections: [], seasons: [], challenges: [], shields: [], settings: defaultSettings() })
