import { useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { DAY_STATE_LABEL, fullDate, type DayState } from '../../domain/habitsView'
import type { DateKey, Habit } from '../../domain/types'
import type { Store } from '../../state/store'
import { newId, Segmented } from './ui'

type Choice = 'done' | 'skip' | 'miss'
const OPTIONS: { id: Choice; label: string }[] = [{ id: 'done', label: 'Done' }, { id: 'skip', label: 'Skipped' }, { id: 'miss', label: 'Missed' }]
const toChoice = (s: DayState): Choice | null => (s === 'done' ? 'done' : s === 'skip' ? 'skip' : s === 'miss' ? 'miss' : null)

/**
 * Edit one past day (or today): set Done, Skipped or Missed and add a note.
 * Its selection lives here, not in the page. `run` wraps the change so the caller can check for a milestone.
 */
export function DaySheet({ habit, dateKey, state, store, run, onClose }: { habit: Habit; dateKey: DateKey | null; state: DayState; store: Store; run: (change: () => void) => void; onClose: () => void }) {
  const toast = useToast()
  const [choice, setChoice] = useState<Choice | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => { if (dateKey) { setChoice(toChoice(state)); setNote('') } }, [dateKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const off = state === 'off'

  const save = () => {
    if (!dateKey) return
    const initial = toChoice(state)
    if (!off && choice && choice !== initial) {
      run(() => {
        if (choice === 'done') store.completeHabit(habit, dateKey, Date.now())
        else { store.restoreLog(habit, dateKey, undefined); if (choice === 'skip') store.setSkipped(habit, dateKey, true) }
      })
    }
    const text = note.trim()
    if (text) {
      const now = new Date().toISOString()
      void store.addHabitNote({ id: newId(), habitId: habit.id, date: dateKey, text, createdAt: now, updatedAt: now }).catch(() => toast({ message: 'Couldn’t save. Try again.' }))
    }
    onClose()
  }

  return <Sheet open={!!dateKey} onClose={onClose} title={dateKey ? fullDate(dateKey) : ''} size="auto" footer={<button type="button" onClick={save} className="h-12 w-full rounded-control bg-ink font-semibold text-on-ink">Save</button>}>
    <div className="space-y-4 px-5 pb-3 pt-1">
      <p className="-mt-1 text-sm text-muted">{habit.name}{off ? ' · Not a scheduled day' : ` · ${DAY_STATE_LABEL[state]}`}</p>
      {!off && <Segmented label="Status for this day" value={choice} options={OPTIONS} onChange={setChoice} />}
      <textarea value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note for this day" placeholder="Add a note for this day…" maxLength={2000} className="min-h-16 w-full resize-none rounded-[16px] bg-surface p-3 text-[15px] leading-[22px] outline-none" />
    </div>
  </Sheet>
}
