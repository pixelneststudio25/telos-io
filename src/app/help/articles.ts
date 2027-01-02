import type { TabId } from '../../components/Nav'
import type { YouPageId } from '../you/pages'
import type { IconName } from '../../icons'

export const TOPICS = [['Today', 'sparkles'], ['Habits', 'list'], ['Progress', 'mountain'], ['Leagues', 'star'], ['You', 'pencil'], ['Reminders', 'bell'], ['Tasks', 'calendar'], ['Backup and sync', 'cloud'], ['Android app', 'download'], ['Faith', 'candle']] as const satisfies readonly (readonly [string, IconName])[]
export type Topic = (typeof TOPICS)[number][0]
export interface Article { id: string; topic: Topic; title: string; keywords: string; steps: string[]; target?: { tab: TabId; page?: YouPageId }; common?: boolean }
const a = (id: string, topic: Topic, title: string, keywords: string, steps: string[], target?: Article['target'], common?: boolean): Article => ({ id, topic, title, keywords, steps, target, common })
const today = { tab: 'today' } as const
const you = (page: YouPageId) => ({ tab: 'you', page }) as const

export const ARTICLES: Article[] = [
  a('tick', 'Today', 'Finish a habit', 'done complete tick swipe timer checklist count', ['Tap the circle, or swipe the habit to the right.', 'Use + for a count, play for a timer, and tap a checklist to tick its items.', 'Tap Undo on the message if it was a mistake.'], today),
  a('snooze', 'Today', 'Snooze, skip or shield a habit', 'later rest holiday break', ['Swipe a habit left to move it 3 hours later.', 'Press and hold it for Skip, Shield and Edit.'], today),
  a('add', 'Habits', 'Add or change a habit', 'new create edit', ['Tap the + button and fill in the habit.', 'To change one, press and hold it on Today and choose Edit.'], { tab: 'habits' }),
  a('streak', 'Progress', 'How do I keep my streak on a break?', 'streak pause skip shield holiday', ['Skip or Shield a single day from the habit’s menu.', 'For longer, open You, then Pause.'], you('pause'), true),
  a('challenge', 'Progress', 'Start a challenge', 'badge goal days', ['Open Progress and go to Challenges.', 'Pick daily habits and a length. One miss ends the attempt unless a Shield covers it.'], { tab: 'progress' }),
  a('score', 'Leagues', 'Why is my league score low?', 'rank percent friends', ['Your score is the share of your counted habits that you completed, as a percentage.', 'Finish more of what is scheduled to raise it. Open Telos so your latest ticks are sent.'], { tab: 'leagues' }, true),
  a('join', 'Leagues', 'Play with friends', 'invite code link join create', ['Sign in, then open Leagues.', 'Create a league and share its link or code, or join with a friend’s.'], { tab: 'leagues' }),
  a('look', 'You', 'Change how Telos looks', 'theme dark light appearance sound haptics', ['Open You, then Appearance.', 'Choose Device, Light, Dark or Auto. Auto is dark from 7 pm to 6 am.'], you('appearance')),
  a('reminder', 'Reminders', 'Why didn’t my reminder arrive?', 'alarm notification nudge late', ['Open You, then Reminders, and check they are on.', 'Allow notifications for Telos in your phone’s settings.', 'On Android, turn off battery saving for Telos.'], you('reminders'), true),
  a('task', 'Tasks', 'Plan a one-off task', 'todo upcoming urgent alarm repeat date', ['On Today, tap + and choose a task.', 'Pick a date, and a time if you like.', 'Important also reminds you the day before. Urgent repeats.'], today),
  a('backup', 'Backup and sync', 'Back up or restore', 'export file new phone save', ['Open You, then Back up now, to save a file.', 'On another phone, open You, then Restore.'], you('backup')),
  a('sync', 'Backup and sync', 'Use Telos on two devices', 'sign in account google', ['Open You, then Account, and sign in.', 'Sign in with the same account on the other device.'], you('account')),
  a('privacy', 'Backup and sync', 'Privacy and deleting your account', 'data erase remove delete', ['Without signing in, your data stays on this device. Signing in saves it to your account too.', 'Delete your account from You, then Account.', 'Erase all data, in You, clears this device.'], you('account')),
  a('apk', 'Android app', 'Update the Android app', 'apk install version', ['When Telos offers an update, accept it.', 'If Android asks, allow the install.']),
  a('faith', 'Faith', 'Confessions and gratitude', 'journal bible prayer christian', ['Tap the habit card to open it.', 'Read through the confessions, or write three things you are grateful for and tap Save.', 'Tap a finished card to open it again.'], today),
]

const SYNONYMS: Record<string, string> = { alarm: 'reminder', notification: 'reminder', todo: 'task', password: 'account', holiday: 'pause', rank: 'score' }

export function search(list: Article[], query: string): Article[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((x) => {
    const text = `${x.topic} ${x.title} ${x.keywords} ${x.steps.join(' ')}`.toLowerCase()
    return words.every((w) => text.includes(w) || (!!SYNONYMS[w] && text.includes(SYNONYMS[w])))
  })
}
