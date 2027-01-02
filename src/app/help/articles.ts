import type { TabId } from '../../components/Nav'
import type { YouPageId } from '../you/pages'
import type { IconName } from '../../icons'

export const TOPICS = [['Today', 'sparkles'], ['Habits', 'list'], ['Progress', 'mountain'], ['Leagues', 'star'], ['You', 'pencil'], ['Reminders', 'bell'], ['Tasks', 'calendar'], ['Backup and sync', 'cloud'], ['Android app', 'download'], ['Faith', 'candle']] as const satisfies readonly (readonly [string, IconName])[]
export type Topic = (typeof TOPICS)[number][0]
export interface Article { id: string; topic: Topic; title: string; keywords: string; steps: string[]; target?: { tab: TabId; page?: YouPageId }; common?: boolean; demo?: 'swipe' | 'hold' }
const a = (id: string, topic: Topic, title: string, keywords: string, steps: string[], target?: Article['target'], common?: boolean): Article => ({ id, topic, title, keywords, steps, target, common })

export const ARTICLES: Article[] = [
  a("templates", "Habits", "How do I use habit templates?", "ready made routine set plan build own save", ["Open Habits, then Templates.", "Pick a set, choose the habits you want and add your own.", "Add them, or keep the set under My templates."], { tab: 'habits' }, false),
  { ...a("tick", "Today", "How do I finish a habit?", "done complete check mark", ["Tap the circle, or swipe the habit to the right.", "Use + for a count and play for a timer."], { tab: 'today' }, false), demo: 'swipe' },
  a("undo", "Today", "How do I undo a tick?", "mistake untick wrong", ["Tap Undo on the message, or tap the circle again."], { tab: 'today' }, false),
  { ...a("snooze", "Today", "How do I snooze a habit?", "later postpone move", ["Swipe the habit left to move it 3 hours later."], { tab: 'today' }, false), demo: 'swipe' },
  { ...a("skip", "Today", "How do I skip or shield a habit?", "rest miss protect", ["Press and hold the habit.", "Choose Skip or Shield."], { tab: 'today' }, false), demo: 'hold' },
  a("past", "Today", "Can I fill in a day I missed?", "yesterday backfill earlier forgot", ["Use the arrows or the date to go back.", "You can edit up to 7 days back."], { tab: 'today' }, true),
  a("card", "Today", "Why can’t I tick by tapping the card?", "tap anywhere", ["Simple and count habits use the circle or buttons, so a stray tap changes nothing.", "Checklists, timers, confessions and gratitude open from the card."], { tab: 'today' }, false),
  a("add", "Habits", "How do I add a habit?", "new create", ["Tap the + button and fill in the habit."], { tab: 'habits' }, false),
  { ...a("edit", "Habits", "How do I edit a habit?", "change rename schedule days time", ["Press and hold it on Today, then choose Edit."], { tab: 'habits' }, false), demo: 'hold' },
  a("archive", "Habits", "How do I remove a habit?", "delete archive stop hide", ["Open Habits and choose the habit to archive it.", "Archived habits can be restored, or deleted for good."], { tab: 'habits' }, false),
  a("types", "Habits", "What kinds of habit can I make?", "count timer checklist simple", ["Done, count, timer or checklist.", "Pick one when you add the habit."], { tab: 'habits' }, false),
  a("bulk", "Habits", "Can I change many habits at once?", "bulk select multiple", ["Open Habits and use select to act on several together."], { tab: 'habits' }, false),
  a("season", "Habits", "What is a Season?", "goal period group exam", ["A Season is a named stretch of time with its own set of habits.", "Create one from Habits, then Seasons."], { tab: 'habits' }, false),
  a("streak", "Progress", "How do I keep my streak on a break?", "pause holiday sick travel", ["Skip or Shield a single day.", "For longer, open You, then Pause."], { tab: 'you', page: 'pause' }, true),
  a("shield", "Progress", "How many shields do I get?", "protect streak", ["You get 2 shields each month."], { tab: 'progress' }, false),
  a("lost", "Progress", "Why did my streak reset?", "broken lost gone zero", ["A scheduled day was missed without a skip, shield or pause.", "You can still fill in the last 7 days."], { tab: 'progress' }, false),
  a("challenge", "Progress", "How do I start a challenge?", "goal 7 30 66 days", ["Open Progress and go to Challenges.", "Pick daily habits and a length. One miss ends the attempt unless a Shield covers it."], { tab: 'progress' }, false),
  a("badge", "Progress", "How do I earn badges?", "milestone award reward level", ["Badges arrive as your streaks and totals grow. See them on Progress."], { tab: 'progress' }, false),
  a("share", "Progress", "How do I share an achievement?", "card picture post", ["Open a badge or highlight and use Share."], { tab: 'progress' }, false),
  a("join", "Leagues", "How do I play with friends?", "invite code link join create", ["Sign in, then open Leagues.", "Create a league and share its link or code, or join with a friend’s."], { tab: 'leagues' }, false),
  a("score", "Leagues", "Why is my league score low?", "rank percent points", ["Your score is the share of your counted habits that you completed.", "Open Telos so your latest ticks are sent."], { tab: 'leagues' }, true),
  a("cheer", "Leagues", "How do cheers work?", "encourage clap", ["Send a cheer from the standings, once a day for each person."], { tab: 'leagues' }, false),
  a("rematch", "Leagues", "Can we run a league again?", "restart new round", ["When a league ends, choose Run it again."], { tab: 'leagues' }, false),
  a("quiet", "Leagues", "Where did Leagues go?", "missing hidden tab", ["Leagues is hidden in the Quiet reward style.", "Change the style in You."], { tab: 'leagues' }, false),
  a("look", "You", "How do I switch to dark mode?", "theme light appearance auto night colour", ["Open You, then Appearance.", "Choose Device, Light, Dark or Auto. Auto is dark from 7 pm to 6 am."], { tab: 'you', page: 'appearance' }, false),
  a("sound", "You", "How do I turn off sound or vibration?", "haptics mute quiet", ["Open You, then Appearance."], { tab: 'you', page: 'appearance' }, false),
  a("name", "You", "How do I change my name?", "profile", ["Open You and tap your name."], undefined, false),
  a("side", "You", "Can I move the + button?", "left right hand thumb", ["In You, set the Add button side."], undefined, false),
  a("week", "You", "Can my week start on Sunday?", "monday start", ["Change “Week starts on” in You."], undefined, false),
  a("reward", "You", "Can I have fewer celebrations?", "quiet calm animation popup", ["Open You and set Reward style to Quiet or Balanced."], undefined, false),
  a("pause", "You", "How do I pause everything?", "break vacation holiday", ["Open You, then Pause.", "Nothing is due or counted as missed while it is on."], { tab: 'you', page: 'pause' }, false),
  a("reminder", "Reminders", "Why didn’t my reminder arrive?", "alarm notification not working late", ["Open You, then Reminders, and check they are on.", "Allow notifications for Telos in your phone’s settings.", "On Android, turn off battery saving for Telos."], { tab: 'you', page: 'reminders' }, true),
  a("on", "Reminders", "How do I set a reminder?", "alarm notify nudge time", ["Open You, then Reminders.", "Set a time on the habit itself when you edit it."], { tab: 'you', page: 'reminders' }, false),
  a("test", "Reminders", "How do I test notifications?", "check alarm", ["Open You, then Reminders, and send a test notification."], { tab: 'you', page: 'reminders' }, false),
  a("hours", "Reminders", "How do I stop reminders at night?", "quiet hours silence sleep disturb", ["Open You, then Reminders, and set Quiet hours."], { tab: 'you', page: 'reminders' }, false),
  a("private", "Reminders", "Can reminders hide habit names?", "privacy lock screen", ["In Reminders, turn on Hide habit names in notifications."], { tab: 'you', page: 'reminders' }, false),
  a("task", "Tasks", "How do I plan a task?", "todo errand schedule date", ["Tap + and choose a task.", "Pick a date up to a year ahead, and a time if you like."], { tab: 'today' }, false),
  a("levels", "Tasks", "What do Important and Urgent mean?", "priority level", ["Normal reminds once. Important also reminds the day before.", "Urgent repeats and needs a time."], { tab: 'today' }, false),
  a("repeat", "Tasks", "Can a task repeat?", "weekly monthly yearly birthday rent", ["Choose weekly, monthly or yearly when you plan it."], { tab: 'today' }, false),
  a("backup", "Backup and sync", "How do I back up my data?", "export save file", ["Open You, then Back up now.", "Keep the file somewhere other than this phone."], { tab: 'you', page: 'backup' }, false),
  a("restore", "Backup and sync", "How do I move to a new phone?", "restore import transfer", ["Save a backup file on the old phone.", "On the new one, open You, then Restore."], { tab: 'you', page: 'backup' }, false),
  a("sync", "Backup and sync", "How do I use Telos on two devices?", "sign in account google sync", ["Open You, then Account, and sign in.", "Use the same account on the other device."], { tab: 'you', page: 'account' }, false),
  a("privacy", "Backup and sync", "Is my data private?", "privacy security who sees", ["Without signing in, your data stays on this device.", "Signing in saves it to your account too."], { tab: 'you', page: 'account' }, false),
  a("delete", "Backup and sync", "How do I delete my account or data?", "erase remove wipe", ["Delete your account from You, then Account.", "Erase all data, in You, clears this device."], { tab: 'you', page: 'account' }, false),
  a("apk", "Android app", "How do I update the Android app?", "apk install version new", ["When Telos offers an update, accept it.", "If Android asks, allow the install."], undefined, false),
  a("faith", "Faith", "How do confessions and gratitude work?", "journal bible prayer christian write", ["Tap the habit card to open it.", "Read the confessions, or write what you are grateful for and save.", "Tap a finished card to open it again."], { tab: 'today' }, false),
  a("mode", "Faith", "How do I turn Christian mode on or off?", "verses faith", ["Use the switch in the menu behind your picture."], { tab: 'today' }, false),
]

const SYNONYMS: Record<string, string> = { alarm: 'reminder', notification: 'reminder', todo: 'task', password: 'account', holiday: 'pause', rank: 'score' }
const FILLER = new Set('how do i can to my the a an is why what does did didnt t of on in it me you and or for'.split(' '))
export const words = (s: string) => s.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/).filter((w) => w && !FILLER.has(w))

/** 2 for a start-of-word match, 1 for one typo, 0 otherwise. */
export function near(a: string, b: string): number {
  if (b.startsWith(a)) return 2
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return 0
  let i = 0
  while (a[i] === b[i]) i++
  const rest = (x: number, y: number) => a.slice(i + x) === b.slice(i + y)
  return rest(1, 1) || rest(1, 0) || rest(0, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2)) ? 1 : 0
}

/** Closest questions first. At least half of the meaningful words must match. */
export function search(list: Article[], query: string): Article[] {
  const asked = words(query)
  return list.map((x) => {
    const strong = words(`${x.title} ${x.keywords} ${x.topic}`), weak = words(x.steps.join(' '))
    let score = 0, hits = 0
    for (const w of asked) {
      const forms = SYNONYMS[w] ? [w, SYNONYMS[w]] : [w]
      const best = Math.max(0, ...forms.flatMap((f) => [...strong.map((s) => near(f, s) * 3), ...weak.map((s) => near(f, s))]))
      if (best) { hits++; score += best }
    }
    return { x, score: hits * 2 >= asked.length ? score : 0 }
  }).filter((r) => r.score).sort((a, b) => b.score - a.score).map((r) => r.x)
}

/** Guides that can point at the exact control: the tab, then the control's data-tour name. */
export const SHOW: Record<string, [TabId, string]> = {
  reminder: ['you', 'reminders'], on: ['you', 'reminders'], test: ['you', 'reminders'], add: ['today', 'add'], task: ['today', 'add'],
  look: ['today', 'theme'], mode: ['today', 'theme'], challenge: ['progress', 'challenges'], bulk: ['habits', 'select'],
}
