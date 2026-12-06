import { useState } from 'react'
import { useToast } from '../../components/Toast'
import type { DateKey, Habit, HabitNote } from '../../domain/types'
import type { Store } from '../../state/store'
import { fmtDate, MenuButton, newId, surface } from './ui'

const when = (n: HabitNote) => `${fmtDate(n.date)} · ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(n.createdAt))}`

function NoteCard({ note, store }: { note: HabitNote; store: Store }) {
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(note.text)
  const save = () => {
    const next = text.trim()
    if (next) void store.updateHabitNote({ ...note, text: next, updatedAt: new Date().toISOString() }).catch(() => toast({ message: 'Couldn’t save. Try again.' }))
    else setText(note.text) // empty text keeps the old note
    setEditing(false)
  }
  const remove = () => {
    void store.updateHabitNote({ ...note, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }).catch(() => toast({ message: 'Couldn’t save. Try again.' }))
    toast({ message: 'Note deleted', action: { label: 'Undo', onClick: () => { void store.updateHabitNote({ ...note, deletedAt: null }).catch(() => toast({ message: 'Couldn’t save. Try again.' })) } } })
  }
  return <article className={`${surface} p-4`}>
    <div className="flex items-center justify-between gap-2"><time className="text-[13px] text-muted">{when(note)}</time>
      <MenuButton size={40} label="Note actions" items={[{ label: 'Edit', onSelect: () => { setText(note.text); setEditing(true) } }, { label: 'Delete', danger: true, onSelect: remove }]} /></div>
    {editing
      ? <div className="mt-2"><textarea autoFocus aria-label="Edit note" value={text} onChange={(e) => setText(e.target.value)} className="min-h-16 w-full resize-none rounded-[16px] bg-tint p-3 text-[15px] leading-[22px] outline-none" />
        <div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => { setText(note.text); setEditing(false) }} className="h-10 rounded-full bg-tint px-4 text-sm font-medium">Cancel</button><button type="button" onClick={save} className="h-10 rounded-full bg-ink px-4 text-sm font-medium text-on-ink">Save</button></div></div>
      : <p className="mt-1 whitespace-pre-wrap text-[15px] leading-[22px]">{note.text}</p>}
  </article>
}

/**
 * Notes for one habit. They are stored on this device only, so the indicator says so.
 * TODO(sync): when an account backend exists, move these behind a repository with an offline queue and show Synced / Waiting to sync.
 */
export function Journal({ habit, notes, store, today }: { habit: Habit; notes: HabitNote[]; store: Store; today: DateKey }) {
  const toast = useToast()
  const [draft, setDraft] = useState('')
  const add = () => {
    const text = draft.trim()
    if (!text) return
    const now = new Date().toISOString()
    void store.addHabitNote({ id: newId(), habitId: habit.id, date: today, text, createdAt: now, updatedAt: now }).then(() => setDraft('')).catch(() => toast({ message: 'Couldn’t save. Try again.' }))
  }
  const sorted = [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return <div>
    <p className="-mt-1 mb-3 flex items-center justify-end gap-1.5 text-[12px] text-muted"><i aria-hidden="true" className="size-2 rounded-full bg-accent" />Saved on this device</p>
    <textarea value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="New note" placeholder="Add a note…" maxLength={2000} className="min-h-16 w-full resize-none rounded-[16px] bg-surface p-3 text-[15px] leading-[22px] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--muted)_22%,transparent)] outline-none" />
    <button type="button" disabled={!draft.trim()} onClick={add} className="mt-2 h-12 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40">Save note</button>
    <div className="mt-4 space-y-2">{sorted.length ? sorted.map((n) => <NoteCard key={n.id} note={n} store={store} />) : <p className="py-2 text-sm text-muted">No notes yet. Capture what worked, or what got in the way.</p>}</div>
  </div>
}
