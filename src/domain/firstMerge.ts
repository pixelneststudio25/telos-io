import { mergeTemplates } from './myTemplates'
import { splitKey, type Items } from './syncRecords'
import type { Challenge, DateKey, Habit, HabitNote, Log, Note, Season, Settings } from './types'

const SETTINGS = 'settings/settings'

function mergeBoth(key: string, mine: any, theirs: any): unknown {
  switch (splitKey(key).kind) {
    case 'log': {
      const a = mine as Log, b = theirs as Log
      const out: Log = { ...a, ...b, done: a.done || b.done }
      if (a.value !== undefined || b.value !== undefined) out.value = Math.max(a.value ?? 0, b.value ?? 0)
      if (a.seconds !== undefined || b.seconds !== undefined) out.seconds = Math.max(a.seconds ?? 0, b.seconds ?? 0)
      if (a.items || b.items) out.items = [...new Set([...(b.items ?? []), ...(a.items ?? [])])]
      if (out.done) delete out.skipped
      return out
    }
    case 'note': {
      const a = (mine as Note).text, b = (theirs as Note).text
      return { ...(theirs as Note), text: b.includes(a) ? b : a.includes(b) ? a : `${b}\n\n${a}` }
    }
    case 'habit_note':
    case 'reflection':
      return (mine as HabitNote).updatedAt > (theirs as HabitNote).updatedAt ? mine : theirs
    case 'season':
      return { ...(theirs as Season), habitIds: [...new Set([...(theirs as Season).habitIds, ...(mine as Season).habitIds])] }
    case 'settings': {
      const a = mine as Settings, b = theirs as Settings
      const rewards = a.rewards && b.rewards
        ? { badgesSeen: [...new Set([...b.rewards.badgesSeen, ...a.rewards.badgesSeen])], levelSeen: Math.max(a.rewards.levelSeen, b.rewards.levelSeen) }
        : b.rewards ?? a.rewards
      const templates = mergeTemplates(b.templates, a.templates)
      return { ...b, ...(templates.length ? { templates } : {}), name: b.name || a.name, onboarded: a.onboarded || b.onboarded, ...(rewards ? { rewards } : {}) }
    }
    default:
      return theirs
  }
}

/** "Combine both": everything from each side. Where both hold the same item, nothing done or written is dropped; otherwise the account's copy wins. */
export function combine(phone: Items, account: Items, deleted: Set<string>, today: DateKey): Items {
  const out: Items = new Map(account)
  for (const [key, mine] of phone) {
    if (account.has(key)) out.set(key, mergeBoth(key, mine, account.get(key)))
    else if (!deleted.has(key)) out.set(key, mine) // a delete made on another device stays deleted
  }

  const habits: [string, Habit][] = []
  for (const [key, value] of out) if (splitKey(key).kind === 'habit') habits.push([key, value as Habit])
  const ids = new Set(habits.map(([, h]) => h.id))
  for (const [key, value] of out) {
    const habitId = (value as { habitId?: string }).habitId
    if (!account.has(key) && habitId && !ids.has(habitId)) out.delete(key)
  }
  // The account's habits keep their order and the phone's follow.
  habits.sort(([a, x], [b, y]) => Number(!account.has(a)) - Number(!account.has(b)) || x.order - y.order)
  habits.forEach(([key, h], order) => { if (h.order !== order) out.set(key, { ...h, order }) })

  // Only one challenge may run at a time.
  const open = (c: Challenge) => !c.endedAt && !c.completedAt
  if ([...account].some(([key, c]) => splitKey(key).kind === 'challenge' && open(c as Challenge))) {
    for (const [key, value] of out) {
      if (splitKey(key).kind === 'challenge' && !account.has(key) && open(value as Challenge)) out.set(key, { ...(value as Challenge), endedAt: today, endReason: 'stopped' })
    }
  }
  if (!out.has(SETTINGS) && phone.has(SETTINGS)) out.set(SETTINGS, phone.get(SETTINGS))
  return out
}

/** Names used by a different habit on each side, which would show twice after combining. */
export function matchingNames(phone: Habit[], account: Habit[]): string[] {
  const norm = (h: Habit) => h.name.trim().toLowerCase()
  const ids = new Set(phone.map((h) => h.id))
  const theirs = new Set(account.filter((h) => !h.archivedAt && !ids.has(h.id)).map(norm))
  const accountIds = new Set(account.map((h) => h.id))
  return [...new Set(phone.filter((h) => !h.archivedAt && !accountIds.has(h.id) && theirs.has(norm(h))).map((h) => h.name.trim()))]
}
