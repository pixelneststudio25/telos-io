import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { Toggle } from '../../components/Toggle'
import { CONFESSIONS, type Confession } from '../../domain/confessions'
import { REFLECTION_MAX, type DateKey, type Ritual } from '../../domain/types'
import { playSound } from '../../lib/sound'
import { useStore, type Store } from '../../state/store'
import { newId } from '../habits/ui'

const field = 'min-h-12 w-full rounded-control bg-surface px-4 py-3 outline-none ring-1 ring-[var(--line)] focus:ring-2 focus:ring-accent'
const PROGRESS = 'telos.confessions'

interface Props { kind: Ritual; date: DateKey; store: Store; onDone: () => void; onClose: () => void }

export default function RitualSheet(props: Props) {
  return (
    <Sheet open onClose={props.onClose} title={props.kind === 'gratitude' ? 'Gratitude journal' : 'Daily confessions'}>
      {props.kind === 'gratitude' ? <Gratitude {...props} /> : <Confessions {...props} />}
    </Sheet>
  )
}

function Confessions({ date, store, onDone }: Props) {
  const settings = useStore(store).data.settings
  const hidden = settings.confessionsHidden ?? []
  const own = settings.confessionsOwn ?? []
  const list: Confession[] = [...CONFESSIONS, ...own].filter((c) => !hidden.includes(c.id))
  const [at, setAt] = useState(() => {
    try { const [d, n] = (localStorage.getItem(PROGRESS) ?? '').split('|'); return d === date ? Number(n) || 0 : 0 } catch { return 0 }
  })
  const [manage, setManage] = useState(false)
  const [text, setText] = useState('')
  const i = Math.min(at, Math.max(0, list.length - 1))
  const now = list[i]
  const keep = (n: number) => { setAt(n); try { localStorage.setItem(PROGRESS, `${date}|${n}`) } catch { /* storage unavailable */ } }
  const declare = () => {
    if (i < list.length - 1) { keep(i + 1); return }
    keep(0)
    playSound(settings.sound, 'milestone')
    onDone()
  }
  const add = () => {
    const words = text.trim()
    if (!words || own.length >= 30) return
    void store.updateSettings({ confessionsOwn: [...own, { id: newId(), text: words.slice(0, 200) }] })
    setText('')
  }

  if (manage) return (
    <div className="grid gap-3 pb-6">
      <input aria-label="Your confession" placeholder="I am…" className={field} value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
      <button type="button" className="btn btn-primary min-h-12 w-full" disabled={!text.trim()} onClick={add}>Add mine</button>
      <ul className="grid gap-1">
        {[...own, ...CONFESSIONS].map((c) => (
          <li key={c.id} className="flex min-h-14 items-center justify-between gap-3">
            <span className="text-sm leading-5">{c.text}</span>
            <Toggle label={c.text} checked={!hidden.includes(c.id)} onChange={() => void store.updateSettings({ confessionsHidden: hidden.includes(c.id) ? hidden.filter((x) => x !== c.id) : [...hidden, c.id] })} />
          </li>
        ))}
      </ul>
      <button type="button" className="min-h-12 font-semibold text-muted" onClick={() => setManage(false)}>Back to confessions</button>
    </div>
  )

  return (
    <div className="flex min-h-[55vh] flex-col pb-4 text-center">
      {now ? <>
        <p className="text-xs font-semibold text-muted">{i + 1} of {list.length}</p>
        <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-[var(--line)]"><div className="h-full origin-left bg-[var(--gold)] transition-transform duration-300" style={{ transform: `scaleX(${(i + 1) / list.length})` }} /></div>
        <div key={now.id} aria-live="polite" className="badge-pop flex flex-1 flex-col justify-center py-6">
          <p className="serif text-[30px] leading-[38px]">{now.text}</p>
          {now.verse && <p className="mx-auto mt-6 max-w-[34ch] text-sm leading-6 text-muted">{now.verse}<span className="mt-1 block font-semibold text-accent">{now.ref}</span></p>}
        </div>
        <button type="button" className="btn btn-primary min-h-14 w-full" onClick={declare}>I declare it</button>
      </> : <p className="my-auto text-muted">Every confession is hidden.</p>}
      <div className="mt-2 flex justify-between text-sm font-semibold text-muted">
        <button type="button" className="min-h-11 px-2" disabled={i === 0} onClick={() => keep(i - 1)}>Previous</button>
        <button type="button" className="min-h-11 px-2" onClick={() => setManage(true)}>Edit my list</button>
      </div>
    </div>
  )
}

/** Saved as a reflection, so it syncs and is backed up with the rest. */
function Gratitude({ date, store, onDone }: Props) {
  const existing = useStore(store).data.reflections.find((r) => r.date === date && r.promptId === 'gratitude' && !r.deletedAt)
  const [items, setItems] = useState(() => [0, 1, 2].map((n) => existing?.chips[n] ?? ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const words = items.map((x) => x.trim())
  const save = async () => {
    setBusy(true); setError(false)
    const now = new Date().toISOString()
    const next = { date, promptId: 'gratitude', chips: words, text: words.join('\n').slice(0, REFLECTION_MAX), updatedAt: now }
    try {
      if (existing) await store.updateReflection({ ...existing, ...next })
      else await store.addReflection({ id: newId(), createdAt: now, ...next })
      onDone()
    } catch { setError(true); setBusy(false) }
  }
  return (
    <div className="grid gap-3 pb-6">
      <p className="text-sm text-muted">Three things you are grateful for today. Only you can see them.</p>
      {items.map((value, n) => (
        <input key={n} aria-label={`Gratitude ${n + 1}`} placeholder={`${n + 1}.`} className={field} value={value} maxLength={150}
          onChange={(e) => setItems(items.map((x, k) => k === n ? e.target.value : x))} />
      ))}
      <button type="button" className="btn btn-primary min-h-13 w-full" disabled={busy || words.some((x) => !x)} onClick={() => void save()}>Save</button>
      {error && <p role="alert" className="text-sm">Couldn’t save. Try again.</p>}
    </div>
  )
}
