import type { IconName } from '../../icons'
import type { Data, DateKey } from '../../domain/types'
import { fmtDate } from '../challenges/shared'

/** Every row on the You hub that opens a subscreen. Later batches replace the placeholder body for their ids. */
export type YouPageId =
  | 'name' | 'reflections'
  | 'appearance' | 'reward' | 'weekstart' | 'haptics' | 'sound' | 'backgrounds' | 'addside'
  | 'reminders' | 'install'
  | 'backup' | 'restore' | 'csv' | 'archived' | 'storage' | 'freshstart'
  | 'seasons' | 'pause'
  | 'how' | 'whatsnew'
  | 'erase'
  | 'account'

export const PAGE_TITLES: Record<YouPageId, string> = {
  name: 'Name', reflections: 'Reflections', appearance: 'Appearance', reward: 'Reward style', weekstart: 'Week starts on', haptics: 'Haptics', sound: 'Sound', backgrounds: 'Backgrounds', addside: 'Add button side',
  reminders: 'Reminders', install: 'Install app',
  backup: 'Back up now', restore: 'Restore', csv: 'Export CSV', archived: 'Archived habits', storage: 'Storage status',
  seasons: 'Seasons', pause: 'Pause',
  how: 'How Telos works', whatsnew: 'What’s new',
  freshstart: 'Fresh start',
  erase: 'Erase all data',
  account: 'Account',
}

const THEME = { device: 'Device', light: 'Light', dark: 'Dark', auto: 'Auto' } as const
const REWARD = { quiet: 'Quiet', balanced: 'Balanced', full: 'Full' } as const

/** The live value shown on the right of each row. Empty string = nothing to show. */
export function rowValue(id: YouPageId, data: Data, today: DateKey): string {
  const s = data.settings
  switch (id) {
    case 'name': return s.name.trim() || 'Add your name'
    case 'reflections': { const n = data.reflections.filter((r) => !r.deletedAt).length; return n ? String(n) : 'None' }
    case 'appearance': return THEME[s.theme]
    case 'reward': return REWARD[s.reward]
    case 'weekstart': return s.weekStart === 1 ? 'Monday' : 'Sunday'
    case 'haptics': return s.haptics ? 'On' : 'Off'
    case 'sound': return s.sound ? 'On' : 'Off'
    case 'addside': return s.addSide === 'right' ? 'Right' : 'Left'
    case 'reminders': return s.remindersOn ? 'On' : 'Off'
    case 'install': return ''
    case 'backgrounds': return '' // per device, so the hub row reads it live
    case 'backup': {
      if (!s.lastBackupAt) return 'Never'
      const d = new Date(s.lastBackupAt)
      return Number.isNaN(d.getTime()) ? 'Never' : fmtDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    }
    case 'archived': return String(data.habits.filter((h) => !!h.archivedAt).length)
    case 'seasons': return data.seasons.length ? String(data.seasons.length) : 'None'
    case 'pause': {
      const p = s.pause
      if (!p) return 'Off'
      if (p.from > today) return 'Scheduled'
      return !p.to || today <= p.to ? 'On' : 'Off'
    }
    default: return ''
  }
}

/** The icon and one plain line shown on each hub row. */
export const ROW_INFO: Record<YouPageId, { icon: IconName; hint: string }> = {
  name: { icon: 'pencil', hint: 'What Telos calls you' },
  account: { icon: 'cloud', hint: 'Keep your devices in step' },
  reflections: { icon: 'journal', hint: 'Look back on your notes' },
  reminders: { icon: 'bell', hint: 'When Telos nudges you' },
  appearance: { icon: 'palette', hint: 'Light, dark or your phone’s choice' },
  backgrounds: { icon: 'mountain', hint: 'Soft scenery behind your screens' },
  reward: { icon: 'sparkles', hint: 'How big celebrations feel' },
  sound: { icon: 'music', hint: 'Play a sound when you finish' },
  haptics: { icon: 'bolt', hint: 'A small buzz on each tick' },
  weekstart: { icon: 'calendar', hint: 'The first day of your week' },
  addside: { icon: 'plus', hint: 'Which side the + button sits' },
  backup: { icon: 'download', hint: 'Save everything to one file' },
  restore: { icon: 'upload', hint: 'Bring a backup file back' },
  csv: { icon: 'list', hint: 'Open your history in a spreadsheet' },
  archived: { icon: 'archive', hint: 'Habits you’ve put away' },
  storage: { icon: 'shield', hint: 'How safe this phone keeps your data' },
  freshstart: { icon: 'sprout', hint: 'Start your progress over' },
  seasons: { icon: 'sunrise', hint: 'Focused stretches for your habits' },
  pause: { icon: 'pause', hint: 'Take a break without losing streaks' },
  install: { icon: 'download', hint: 'Put Telos on your home screen' },
  how: { icon: 'info', hint: 'The ideas in plain words' },
  whatsnew: { icon: 'star', hint: 'Recent changes' },
  erase: { icon: 'close', hint: 'Removes everything on this phone' },
}
