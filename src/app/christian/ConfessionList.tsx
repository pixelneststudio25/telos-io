import { useState } from 'react'
import { Toggle } from '../../components/Toggle'
import { CONFESSIONS } from '../../domain/confessions'
import { Icon } from '../../icons'
import { useStore, type Store } from '../../state/store'
import { newId, surface } from '../habits/ui'

const MAX_OWN = 30
const field = 'min-h-12 w-full rounded-control bg-tint px-4 outline-none focus:ring-2 focus:ring-accent'

/** The person's list, edited on the habit's own page. Their lines can be changed; the built-in ones can only be hidden. */
export function ConfessionList({ store }: { store: Store }) {
  const { settings } = useStore(store).data
  const own = settings.confessionsOwn ?? []
  const hidden = settings.confessionsHidden ?? []
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)

  const add = () => {
    const words = text.trim()
    if (!words || own.length >= MAX_OWN) return
    void store.updateSettings({ confessionsOwn: [...own, { id: newId(), text: words.slice(0, 200) }] })
    setText('')
  }
  const saveEdit = () => {
    const words = editing?.text.trim()
    if (editing && words) void store.updateSettings({ confessionsOwn: own.map((c) => (c.id === editing.id ? { ...c, text: words } : c)) })
    setEditing(null)
  }
  const remove = (id: string) => void store.updateSettings({ confessionsOwn: own.filter((c) => c.id !== id), confessionsHidden: hidden.filter((x) => x !== id) })
  const toggle = (id: string, label: string) => (
    <Toggle label={label} checked={!hidden.includes(id)} onChange={() => void store.updateSettings({ confessionsHidden: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id] })} />
  )

  return (
    <section data-testid="confession-list" className={`${surface} mt-4 p-4`}>
      <h2 className="serif text-[22px] leading-7">My confessions</h2>
      <p className="text-[13px] text-muted">{[...CONFESSIONS, ...own].filter((c) => !hidden.includes(c.id)).length} in your daily list</p>
      {own.length < MAX_OWN && (
        <div className="mt-3 flex gap-2">
          <input aria-label="Your confession" placeholder="Add your own: I am…" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} className={field} />
          <button type="button" className="btn btn-primary min-h-12 px-4" disabled={!text.trim()} onClick={add}>Add</button>
        </div>
      )}
      <ul className="mt-2 divide-y divide-[var(--line)]">
        {own.map((c) => (
          <li key={c.id} className="flex min-h-14 items-center gap-2 py-2">
            {editing?.id === c.id ? <>
              <input autoFocus aria-label="Edit confession" maxLength={200} value={editing.text} onChange={(e) => setEditing({ id: c.id, text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit() }} className={field} />
              <button type="button" className="min-h-11 px-2 font-semibold text-accent" onClick={saveEdit}>Save</button>
            </> : <>
              <button type="button" aria-label={`Edit ${c.text}`} className="min-w-0 flex-1 text-left text-sm leading-5" onClick={() => setEditing(c)}>{c.text}<span className="block text-xs text-accent">Yours. Tap to edit</span></button>
              <button type="button" aria-label={`Delete ${c.text}`} className="grid size-11 shrink-0 place-items-center text-muted" onClick={() => remove(c.id)}><Icon name="close" size={16} /></button>
              {toggle(c.id, c.text)}
            </>}
          </li>
        ))}
        {CONFESSIONS.map((c) => (
          <li key={c.id} className="flex min-h-14 items-center gap-3 py-2">
            <span className={`min-w-0 flex-1 text-sm leading-5 ${hidden.includes(c.id) ? 'text-muted' : ''}`}>{c.text}<span className="block text-xs text-muted">{c.ref}</span></span>
            {toggle(c.id, c.text)}
          </li>
        ))}
      </ul>
    </section>
  )
}
