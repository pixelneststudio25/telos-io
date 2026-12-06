import { toKey } from '../domain/dates'
import { nextTickable } from '../domain/today'
import type { Store } from '../state/store'
import type { ToastInput } from '../components/Toast'

/**
 * Home Screen shortcuts open /?add=1 and /?next=1. Run once after setup; the flag is removed from the address
 * first, so a reload never repeats it.
 * add: opens the Add sheet. next: ticks the next one-tap habit and offers Undo.
 */
export function runLaunchShortcut(o: { store: Store; toast: (t: ToastInput) => void; openAdd: () => void; now?: Date }): 'add' | 'next' | null {
  if (typeof location === 'undefined') return null
  const q = new URLSearchParams(location.search)
  const kind = q.get('add') === '1' ? 'add' : q.get('next') === '1' ? 'next' : null
  if (!kind) return null
  history.replaceState(history.state, '', location.pathname)
  if (kind === 'add') { o.openAdd(); return kind }
  const now = o.now ?? new Date()
  const key = toKey(now)
  const row = nextTickable(o.store.getSnapshot().data, key, now.getHours())
  if (!row) { o.toast({ message: 'Nothing to tick with one tap' }); return kind }
  const before = o.store.snapshotLog(row.habit, key)
  o.store.completeHabit(row.habit, key, now.getTime())
  o.toast({ message: `Done: ${row.habit.name}`, action: { label: 'Undo', onClick: () => o.store.restoreLog(row.habit, key, before) } })
  return kind
}
