import { useEffect, useState } from 'react'
import { Checkbox, DateField } from '../../components/Wheel'
import { Sheet } from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { addDays } from '../../domain/dates'
import { scheduleLabel } from '../../domain/habitMetrics'
import type { Data, DateKey, Season } from '../../domain/types'
import type { Store } from '../../state/store'
import { newId, TODAY } from './ui'

type SeasonTemplate = '7-day reset' | '30-day sprint' | 'Exam period' | 'Custom'
type SeasonDraft = { name: string; template: SeasonTemplate; startsAt: DateKey; endsAt: DateKey; intention: string; habitIds: string[] }

function emptySeasonDraft(today: DateKey): SeasonDraft {
  return { name: '', template: 'Custom', startsAt: today, endsAt: addDays(today, 6), intention: '', habitIds: [] }
}

/** Editing an existing Season (dates, intention, habits). Creating a new one uses the lighter SeasonSheet. */
export function SeasonEditor({ open, onClose, store, existing, data, onSaved }: { open: boolean; onClose: () => void; store: Store; existing: Season | null; data: Data; onSaved: (id: string) => void }) {
  const toast = useToast()
  const today = TODAY()
  const [draft, setDraft] = useState<SeasonDraft>(() => emptySeasonDraft(today))
  const [error, setError] = useState('')
  const [discardOpen, setDiscardOpen] = useState(false)
  const requestClose = () => {
    if (!open) return
    const original = existing ? { name: existing.name, startsAt: existing.startsAt, endsAt: existing.endsAt, intention: existing.intention ?? '', habitIds: existing.habitIds.filter((id) => data.habits.some((h) => h.id === id && !h.archivedAt)) } : emptySeasonDraft(today)
    const changed = draft.name !== original.name || draft.startsAt !== original.startsAt || draft.endsAt !== original.endsAt || draft.intention !== original.intention || draft.habitIds.join('|') !== original.habitIds.join('|')
    if (changed) setDiscardOpen(true)
    else onClose()
  }
  useEffect(() => {
    if (!open) return
    setDraft(existing ? { name: existing.name, template: 'Custom', startsAt: existing.startsAt, endsAt: existing.endsAt, intention: existing.intention ?? '', habitIds: existing.habitIds.filter((id) => data.habits.some((h) => h.id === id && !h.archivedAt)) } : emptySeasonDraft(today))
    setError('')
  }, [open, existing?.id])
  const activeHabits = data.habits.filter((h) => !h.archivedAt).sort((a, b) => a.order - b.order)
  const chooseTemplate = (template: SeasonTemplate) => setDraft((value) => {
    if (template === '7-day reset') return { ...value, template, name: value.name || '7-day reset', endsAt: addDays(value.startsAt, 6) }
    if (template === '30-day sprint') return { ...value, template, name: value.name || '30-day sprint', endsAt: addDays(value.startsAt, 29) }
    return { ...value, template, name: value.name || (template === 'Exam period' ? 'Exam period' : '') }
  })
  const setStart = (startsAt: DateKey) => setDraft((value) => {
    const span = value.template === '7-day reset' ? 6 : value.template === '30-day sprint' ? 29 : Math.max(0, Math.round((new Date(`${value.endsAt}T12:00:00`).getTime() - new Date(`${value.startsAt}T12:00:00`).getTime()) / 86400000))
    return { ...value, startsAt, endsAt: value.template === 'Custom' || value.template === 'Exam period' ? value.endsAt < startsAt ? startsAt : value.endsAt : addDays(startsAt, span) }
  })
  const save = async () => {
    const name = draft.name.trim()
    if (!name || name.length > 48) { setError('Enter a Season name between 1 and 48 characters.'); return }
    if (!draft.startsAt || !draft.endsAt || draft.endsAt < draft.startsAt) { setError('The end date must be on or after the start date.'); return }
    const next: Season = { id: existing?.id ?? newId(), name, startsAt: draft.startsAt, endsAt: draft.endsAt, ...(draft.intention.trim() ? { intention: draft.intention.trim() } : {}), habitIds: existing?.habitIds ?? [], ...(existing?.closeoutSeenAt ? { closeoutSeenAt: existing.closeoutSeenAt } : {}) }
    try {
      await store.saveSeasonWithHabits(next, draft.habitIds, today)
      toast({ message: existing ? 'Season updated' : 'Season created' })
      setDiscardOpen(false); onClose(); onSaved(next.id)
    } catch (error) { setError(error instanceof Error ? error.message : 'Couldn’t save this Season.') }
  }
  return <><Sheet open={open} onClose={requestClose} title={existing ? 'Edit Season' : 'Create a Season'} footer={<div className="space-y-2">{error && <p role="alert" className="text-sm text-danger">{error}</p>}<button type="button" onClick={() => void save()} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">{existing ? 'Save Season' : 'Create Season'}</button></div>}>
    <div className="space-y-5 px-5 py-5">
      <div><label htmlFor="season-name" className="mb-2 block text-xs font-semibold uppercase tracking-[.1em] text-muted">Name</label><input id="season-name" value={draft.name} maxLength={48} onChange={(event) => setDraft((v) => ({ ...v, name: event.target.value }))} placeholder="A season for focused work" className="h-14 w-full rounded-control bg-surface px-4 text-base outline-none" /></div>
      {!existing && <div><p className="mb-2 text-xs font-semibold uppercase tracking-[.1em] text-muted">Start with a template</p><div className="grid grid-cols-2 gap-2">{(['7-day reset', '30-day sprint', 'Exam period', 'Custom'] as SeasonTemplate[]).map((template) => <button key={template} type="button" aria-pressed={draft.template === template} onClick={() => chooseTemplate(template)} className={`min-h-12 rounded-control px-3 text-sm font-semibold ${draft.template === template ? 'bg-ink text-on-ink' : 'bg-tint text-muted'}`}>{template}</button>)}</div><p className="mt-2 text-xs text-muted">Templates set a name and duration. You can change either.</p></div>}
      <div className="grid grid-cols-2 gap-3"><div><label htmlFor="season-start" className="mb-2 block text-xs font-semibold text-muted">Starts</label><DateField id="season-start" label="Start date" value={draft.startsAt} onChange={setStart} /></div><div><label htmlFor="season-end" className="mb-2 block text-xs font-semibold text-muted">Ends (inclusive)</label><DateField id="season-end" label="End date" min={draft.startsAt} value={draft.endsAt} onChange={(endsAt) => setDraft((v) => ({ ...v, endsAt }))} /></div></div>
      <div><label htmlFor="season-intention" className="mb-2 block text-xs font-semibold uppercase tracking-[.1em] text-muted">Intention <span className="normal-case font-normal">(optional)</span></label><textarea id="season-intention" value={draft.intention} maxLength={180} rows={3} onChange={(event) => setDraft((v) => ({ ...v, intention: event.target.value }))} placeholder="What would make this period meaningful?" className="w-full resize-none rounded-control bg-surface p-3 text-sm leading-6 outline-none" /></div>
      <div><div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[.1em] text-muted">Habits</p><span className="text-xs text-muted">{draft.habitIds.length} selected</span></div>{activeHabits.length ? <div className="space-y-1 rounded-card bg-surface p-2">{activeHabits.map((habit) => {
        const disabled = !!habit.seasonId && habit.seasonId !== existing?.id
        const checked = draft.habitIds.includes(habit.id)
        return <label key={habit.id} className={`flex min-h-14 items-center gap-3 rounded-control px-2 ${disabled ? 'opacity-45' : ''}`}><Checkbox checked={checked} disabled={disabled} label={habit.name} onChange={() => setDraft((v) => ({ ...v, habitIds: checked ? v.habitIds.filter((id) => id !== habit.id) : [...v.habitIds, habit.id] }))} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{habit.name}</span>{disabled && <span className="block text-[11px] text-muted">Already assigned to another Season</span>}</span><span className="text-xs text-muted">{scheduleLabel(habit)}</span></label>
      })}</div> : <p className="rounded-card bg-surface p-4 text-sm text-muted">Create a habit first, or create a temporary habit from the Season detail after saving.</p>}</div>
    </div>
  </Sheet>
  <Sheet open={discardOpen} onClose={() => setDiscardOpen(false)} title="Discard Season changes?" size="auto" footer={<div className="flex gap-2"><button type="button" onClick={() => setDiscardOpen(false)} className="h-12 flex-1 rounded-control bg-tint font-semibold">Keep editing</button><button type="button" onClick={() => { setDiscardOpen(false); onClose() }} className="h-12 flex-1 rounded-control bg-ink font-semibold text-on-ink">Discard</button></div>}><p className="px-5 py-5 text-sm leading-6 text-muted">Your changes have not been saved. You can keep editing or discard them.</p></Sheet>
  </>
}
