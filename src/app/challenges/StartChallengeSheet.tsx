import stonePath from '../../assets/stone-path.webp'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { Checkbox } from '../../components/Wheel'
import { Icon, type IconName } from '../../icons'
import { habitProblem } from '../../domain/challenge'
import { addDays } from '../../domain/dates'
import type { Challenge, ChallengeLength, Data, DateKey } from '../../domain/types'
import type { Store } from '../../state/store'
import { LENGTHS, defaultName, startLabel, weeklyReason } from './copy'
import { newId, radioKeys } from './shared'

export interface StartPrefill { name: string; length: ChallengeLength; habitIds: string[]; intention?: string }
export const prefillFrom = (c: Challenge): StartPrefill => ({ name: c.name, length: c.length, habitIds: c.habitIds, ...(c.intention ? { intention: c.intention } : {}) })

const field = 'h-14 w-full rounded-control bg-tint px-4 text-[16px] outline-none placeholder:text-muted'
const label = 'mb-2 block text-[13px] font-semibold uppercase tracking-[0.08em] text-muted'

/** Choose a length, the habits in the set, an optional intention and a start day. */
export function StartChallengeSheet({ open, onClose, store, data, today, prefill, onStarted }: {
  open: boolean; onClose: () => void; store: Store; data: Data; today: DateKey; prefill?: StartPrefill | null; onStarted: (c: Challenge) => void
}) {
  const [length, setLength] = useState<ChallengeLength>(30)
  const [name, setName] = useState(defaultName(30))
  const [nameTouched, setNameTouched] = useState(false)
  const [ids, setIds] = useState<string[]>([])
  const [intention, setIntention] = useState('')
  const [start, setStart] = useState<'today' | 'tomorrow'>('today')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const habitsRef = useRef(data.habits)
  habitsRef.current = data.habits

  // Every time the sheet opens it starts fresh, or pre-filled when starting again.
  useEffect(() => {
    if (!open) return
    const len = prefill?.length ?? 30
    setLength(len)
    setName(prefill?.name ?? defaultName(len))
    setNameTouched(!!prefill)
    setIds((prefill?.habitIds ?? []).filter((id) => habitProblem(habitsRef.current.find((h) => h.id === id)) === null))
    setIntention(prefill?.intention ?? '')
    setStart('today')
    setError('')
    setBusy(false)
  }, [open, prefill])

  const habits = useMemo(() => data.habits.filter((h) => !h.archivedAt).sort((a, b) => a.order - b.order), [data.habits])

  const pickLength = (value: ChallengeLength) => { setLength(value); if (!nameTouched) setName(defaultName(value)) }
  const toggle = (id: string) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  const submit = async () => {
    if (!ids.length || busy) return
    setBusy(true); setError('')
    try {
      const made = await store.createChallenge({ id: newId(), name, length, habitIds: ids, startsAt: start === 'today' ? today : addDays(today, 1), ...(intention.trim() ? { intention } : {}) }, today)
      onStarted(made)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t start the challenge. Try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={startLabel}
      footer={<button type="button" disabled={!ids.length || busy} onClick={submit} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40">Start challenge</button>}>
      <div className="grid gap-6 pb-6 pt-2">
        <img src={stonePath} alt="" className="h-28 w-full rounded-card object-cover" />
        <div>
          <span id="challenge-length-label" className={label}>Length</span>
          <div role="radiogroup" aria-labelledby="challenge-length-label" className="grid grid-cols-3 gap-2">
            {LENGTHS.map((l) => (
              <button key={l.value} type="button" role="radio" aria-checked={length === l.value} tabIndex={length === l.value ? 0 : -1} onClick={() => pickLength(l.value)} onKeyDown={radioKeys(LENGTHS.map((x) => x.value), length, pickLength)}
                className={`min-h-14 rounded-control px-2 py-2 text-center ${length === l.value ? 'bg-ink text-on-ink' : 'bg-tint'}`}>
                <span className="block text-[15px] font-semibold">{l.label}</span>
                <span className={`block text-xs ${length === l.value ? 'opacity-80' : 'text-muted'}`}>{l.note}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="challenge-name" className={label}>Name</label>
          <input id="challenge-name" className={field} value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setNameTouched(true) }} />
        </div>

        <fieldset>
          <legend className={label}>Habits in the set</legend>
          {habits.length === 0 && <p className="rounded-card bg-tint p-4 text-sm text-muted">Add a daily habit first.</p>}
          <ul className="grid gap-2">
            {habits.map((h) => {
              const weekly = habitProblem(h) === 'weekly-target'
              return (
                <li key={h.id}>
                  <label className={`flex min-h-14 items-center gap-3 rounded-control bg-tint px-3 py-2 ${weekly ? 'opacity-60' : 'cursor-pointer'}`}>
                    <Checkbox checked={ids.includes(h.id)} disabled={weekly} onChange={() => toggle(h.id)} label={h.name} />
                    <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: `hsl(${h.hue} 68% 52% / .13)`, color: `hsl(${h.hue} 60% var(--lightness))` }}><Icon name={h.icon as IconName} size={18} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block line-clamp-1 text-[15px] font-semibold">{h.name}</span>
                      {weekly && <span className="block text-xs text-muted">{weeklyReason}</span>}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </fieldset>

        <div>
          <label htmlFor="challenge-intention" className={label}>Intention <span className="font-normal normal-case tracking-normal">(optional)</span></label>
          <input id="challenge-intention" className={field} value={intention} maxLength={120} placeholder="Why this matters to you" onChange={(e) => setIntention(e.target.value)} />
        </div>

        <div>
          <span id="challenge-start-label" className={label}>Starts</span>
          <div role="radiogroup" aria-labelledby="challenge-start-label" className="grid grid-cols-2 gap-2">
            {(['today', 'tomorrow'] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={start === s} tabIndex={start === s ? 0 : -1} onClick={() => setStart(s)} onKeyDown={radioKeys(['today', 'tomorrow'] as const, start, setStart)}
                className={`h-14 rounded-control text-[15px] font-semibold ${start === s ? 'bg-ink text-on-ink' : 'bg-tint'}`}>{s === 'today' ? 'Today' : 'Tomorrow'}</button>
            ))}
          </div>
        </div>

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Sheet>
  )
}
