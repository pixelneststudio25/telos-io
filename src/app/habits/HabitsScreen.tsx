import { useBackLayer } from '../../lib/backstack'
import { Checkbox, DateField } from '../../components/Wheel'
import { AnimatePresence, m, Reorder, useDragControls, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { EmptyState } from '../../components/EmptyState'
import { ScreenHeader, type HeaderProgress } from '../../components/ScreenHeader'
import { Sheet } from '../../components/Sheet'
import { SwipeRow, type Side } from '../../components/SwipeRow'
import { useToast } from '../../components/Toast'
import { Icon, type IconName } from '../../icons'
import { addDays, toKey } from '../../domain/dates'
import { getHabitHeatmap, getHabitMetrics, scheduleLabel, typeLabel, seasonDayCount, seasonDayLabel, seasonProgress, type HeatState } from '../../domain/habitMetrics'
import type { Data, DateKey, Habit, HabitNote, Season } from '../../domain/types'
import { useStore, type Store } from '../../state/store'
import { Screen } from '../Screens'

const TODAY = () => toKey(new Date())
const fmtDate = (key: DateKey) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${key}T12:00:00`))
const rangeLabel = (season: Season) => `${fmtDate(season.startsAt)} – ${fmtDate(season.endsAt)}`
const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `t-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const surface = 'rounded-card bg-surface shadow-[0_2px_16px_rgb(15_27_51/0.045)]'
const smallAction = 'grid size-12 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-tint hover:text-ink disabled:opacity-30'

type Segment = 'habits' | 'seasons'
type Page = { kind: 'list' } | { kind: 'habit'; id: string } | { kind: 'season'; id: string } | { kind: 'archived' }
type SeasonTemplate = '7-day reset' | '30-day sprint' | 'Exam period' | 'Custom'
type SeasonDraft = { name: string; template: SeasonTemplate; startsAt: DateKey; endsAt: DateKey; intention: string; habitIds: string[] }

function emptySeasonDraft(today: DateKey): SeasonDraft {
  return { name: '', template: 'Custom', startsAt: today, endsAt: addDays(today, 6), intention: '', habitIds: [] }
}

function SubscreenHeading({ title, detail, onBack, action }: { title: string; detail?: string; onBack: () => void; action?: ReactNode }) {
  return <header className="mb-5 flex items-center gap-2 pt-3">
    <button type="button" onClick={onBack} aria-label="Back" className="grid size-12 shrink-0 place-items-center rounded-full bg-tint"><Icon name="chevronLeft" /></button>
    <div className="min-w-0 flex-1"><h1 className="serif line-clamp-2 text-[27px] leading-8">{title}</h1>{detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}</div>
    {action}
  </header>
}

function HabitTypeIcon({ habit }: { habit: Habit }) {
  const name: IconName = habit.type === 'done' ? 'check' : habit.type === 'count' ? 'plus' : habit.type === 'timer' ? 'timer' : 'list'
  return <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-muted" aria-label={`${habit.type} habit`}><Icon name={name} size={15} /></span>
}

function HabitRow({ habit, streak, onOpen, onEdit, onArchive, onMove, onDragEnd, first, last, reorderDisabled, swipeSide, setSwipeSide }: {
  habit: Habit; streak: string; onOpen: () => void; onEdit: () => void; onArchive: () => void;
  onMove: (direction: -1 | 1) => void; onDragEnd: () => void; first: boolean; last: boolean; reorderDisabled: boolean;
  swipeSide: Side | null; setSwipeSide: (side: Side | null) => void
}) {
  const dragControls = useDragControls()
  const row = <SwipeRow open={swipeSide} onOpenChange={setSwipeSide}
    leading={[{ label: 'Edit', icon: 'pencil', tone: 'tint', onClick: onEdit }]}
    trailing={[{ label: 'Archive', icon: 'archive', tone: 'ink', onClick: onArchive }]}>
    <div className={`${surface} relative flex min-h-[82px] items-center gap-2 px-3 py-2`}>
      {!reorderDisabled && <button type="button" aria-label={`Drag ${habit.name} to reorder`} onPointerDown={(event) => { event.stopPropagation(); dragControls.start(event) }}
        onClick={(event) => event.stopPropagation()} className="grid size-12 shrink-0 cursor-grab touch-none place-items-center rounded-full text-muted active:cursor-grabbing active:bg-tint"><Icon name="grip" size={24} /></button>}
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left">
        <span className="grid size-11 shrink-0 place-items-center rounded-[16px]" style={{ background: `hsl(${habit.hue} 68% 52% / .13)`, color: `hsl(${habit.hue} 60% var(--lightness))` }}><Icon name={habit.icon as IconName} size={22} /></span>
        <span className="min-w-0 flex-1"><span className="block line-clamp-2 text-[15px] font-semibold leading-5">{habit.name}</span><span className="mt-0.5 block line-clamp-2 text-xs text-muted">{scheduleLabel(habit)}</span><span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted"><HabitTypeIcon habit={habit} />{typeLabel(habit)}</span></span>
        {streak && <span className="shrink-0 rounded-full bg-tint px-2.5 py-1 text-xs font-semibold tabular-nums">{streak}</span>}
        <Icon name="chevronRight" size={17} />
      </button>
      {!reorderDisabled && <div className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 flex-col gap-0.5 opacity-0 transition-opacity focus-within:pointer-events-auto focus-within:opacity-100">
        <button type="button" aria-label={`Move ${habit.name} up`} title="Move up" disabled={first} onClick={() => onMove(-1)} className={`${smallAction} pointer-events-auto bg-surface/90 shadow-sm`}><span className="rotate-180"><Icon name="chevronDown" size={15} /></span></button>
        <button type="button" aria-label={`Move ${habit.name} down`} title="Move down" disabled={last} onClick={() => onMove(1)} className={`${smallAction} pointer-events-auto bg-surface/90 shadow-sm`}><Icon name="chevronDown" size={15} /></button>
      </div>}
    </div>
  </SwipeRow>
  return reorderDisabled
    ? <m.div layout className="rounded-card">{row}</m.div>
    : <Reorder.Item value={habit} layout dragListener={false} dragControls={dragControls} onDragEnd={onDragEnd} className="rounded-card">{row}</Reorder.Item>
}

function HabitList({ data, store, onOpen, onEdit, onCreate }: { data: Data; store: Store; onOpen: (id: string) => void; onEdit: (habit: Habit) => void; onCreate: () => void }) {
  const toast = useToast()
  const today = TODAY()
  const [query, setQuery] = useState('')
  const [swiped, setSwiped] = useState<{ id: string; side: Side } | null>(null)
  const [dragOrder, setDragOrder] = useState<string[]>([])
  const dragOrderRef = useRef<string[]>([])
  const active = useMemo(() => data.habits.filter((habit) => !habit.archivedAt).sort((a, b) => a.order - b.order), [data.habits])
  const activeIds = active.map((habit) => habit.id)
  const activeIdsKey = activeIds.join('\u0000')
  useEffect(() => { dragOrderRef.current = activeIds; setDragOrder(activeIds) }, [activeIdsKey])
  useEffect(() => { if (active.length <= 7 && query) setQuery('') }, [active.length, query])
  const orderedActive = (dragOrder.length === active.length ? dragOrder.map((id) => active.find((habit) => habit.id === id)).filter((habit): habit is Habit => !!habit) : active)
  const updateDragOrder = (items: Habit[]) => {
    const next = items.map((item) => item.id)
    dragOrderRef.current = next
    setDragOrder(next)
  }
  const persistDragOrder = () => { void store.reorderHabits(dragOrderRef.current).catch(() => toast({ message: 'Couldn’t save the new order. Try again.' })) }
  const filtered = useMemo(() => {
    const clean = query.trim().toLocaleLowerCase()
    return clean ? active.filter((habit) => habit.name.toLocaleLowerCase().includes(clean)) : active
  }, [active, query])
  const streaks = useMemo(() => new Map<string, string>(active.map((habit): [string, string] => {
    const metrics = getHabitMetrics(habit, data, today)
    const visible = !habit.trackStreak ? '' : habit.weeklyTarget ? (metrics.weeklyStreak > 0 ? `${metrics.weeklyStreak} wk` : '') : (metrics.currentStreak > 0 ? `${metrics.currentStreak} day${metrics.currentStreak === 1 ? '' : 's'}` : '')
    return [habit.id, visible]
  })), [active, data, today])

  const reorder = async (fromId: string, toIndex: number) => {
    const ids = active.map((habit) => habit.id)
    const from = ids.indexOf(fromId)
    if (from < 0 || toIndex < 0 || toIndex >= ids.length || from === toIndex) return
    const [id] = ids.splice(from, 1)
    ids.splice(toIndex, 0, id)
    try { await store.reorderHabits(ids) } catch { toast({ message: 'Couldn’t save the new order. Try again.' }) }
  }
  const move = (id: string, direction: -1 | 1) => {
    const index = active.findIndex((habit) => habit.id === id)
    void reorder(id, index + direction)
  }
  const archive = async (habit: Habit) => {
    try {
      await store.archiveHabit(habit.id, today)
      setSwiped(null)
      toast({ message: `${habit.name} archived`, action: { label: 'Undo', onClick: () => { void store.restoreHabit(habit.id).then(() => toast({ message: `${habit.name} restored` })).catch(() => toast({ message: 'Couldn’t restore that habit.' })) } } })
    } catch { toast({ message: 'Couldn’t archive that habit. Try again.' }) }
  }


  return <>
    {active.length > 7 && <div className="mt-5 flex h-12 items-center gap-2 rounded-control bg-tint px-3 text-muted"><Icon name="search" size={18} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search habits" aria-label="Search habits" className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted" />{query && <button type="button" onClick={() => setQuery('')} className="grid size-12 place-items-center" aria-label="Clear search"><Icon name="close" size={16} /></button>}</div>}
    {query.trim() && <p className="mt-3 text-xs text-muted" aria-live="polite">{filtered.length} {filtered.length === 1 ? 'match' : 'matches'} · Clear search to reorder</p>}
    {active.length > 0 && <div className="mt-5">
      {query.trim() ? <div className="space-y-2">{filtered.map((habit) => <HabitRow key={habit.id} habit={habit} streak={streaks.get(habit.id) ?? ''} onOpen={() => onOpen(habit.id)} onEdit={() => onEdit(habit)} onArchive={() => void archive(habit)}
        onMove={(direction) => move(habit.id, direction)} onDragEnd={() => {}} first={active.findIndex((item) => item.id === habit.id) === 0} last={active.findIndex((item) => item.id === habit.id) === active.length - 1} reorderDisabled swipeSide={swiped?.id === habit.id ? swiped.side : null} setSwipeSide={(side) => setSwiped(side ? { id: habit.id, side } : null)} />)}</div>
        : <Reorder.Group axis="y" values={orderedActive} onReorder={updateDragOrder} className="space-y-2">
          {orderedActive.map((habit, index) => <HabitRow key={habit.id} habit={habit} streak={streaks.get(habit.id) ?? ''} onOpen={() => onOpen(habit.id)} onEdit={() => onEdit(habit)} onArchive={() => void archive(habit)}
            onMove={(direction) => move(habit.id, direction)} onDragEnd={persistDragOrder} first={index === 0} last={index === orderedActive.length - 1} reorderDisabled={false} swipeSide={swiped?.id === habit.id ? swiped.side : null} setSwipeSide={(side) => setSwiped(side ? { id: habit.id, side } : null)} />)}
        </Reorder.Group>}
    </div>}
    {active.length > 0 && !filtered.length && <div role="status" aria-live="polite" className={`${surface} mt-5 px-5 py-7 text-center`}><p className="font-semibold">No habits found</p><p className="mt-1 text-sm text-muted">Try another name or clear your search.</p><button type="button" onClick={() => setQuery('')} className="mt-4 min-h-12 px-3 text-sm font-semibold text-accent">Clear search</button></div>}
    {!active.length && <EmptyState title="Make space for what matters" body="Create your first habit. You can edit its rhythm, track progress and keep its history here." action="Create a habit" onAction={onCreate} />}
    <button type="button" onClick={() => onOpen('__archived__')} className="mt-4 flex min-h-12 w-full items-center justify-between border-t border-[var(--line)] pt-3 text-left text-sm font-semibold text-muted"><span>Archived habits</span><span className="flex items-center gap-2"><span className="text-xs font-normal">{data.habits.filter((habit) => !!habit.archivedAt).length}</span><Icon name="chevronRight" size={17} /></span></button>
  </>
}

function HabitDetail({ habit, data, store, onBack, onEdit, onToast }: { habit: Habit; data: Data; store: Store; onBack: () => void; onEdit: (habit: Habit) => void; onToast: (message: string) => void }) {
  const today = TODAY()
  const toast = useToast()
  const [journalOpen, setJournalOpen] = useState(false)
  const [editingNote, setEditingNote] = useState<HabitNote | null>(null)
  const [noteText, setNoteText] = useState('')
  const [deleteNote, setDeleteNote] = useState<HabitNote | null>(null)
  const [confirmUnassign, setConfirmUnassign] = useState(false)
  const [restoreChoiceOpen, setRestoreChoiceOpen] = useState(false)
  const metrics = useMemo(() => getHabitMetrics(habit, data, today), [habit, data, today])
  const heat = useMemo(() => getHabitHeatmap(habit, data, today), [habit, data, today])
  const notes = useMemo(() => data.habitNotes.filter((note) => note.habitId === habit.id).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)), [data.habitNotes, habit.id])
  const season = data.seasons.find((item) => item.id === habit.seasonId)
  const type = habit.type === 'done' ? 'Done or not' : habit.type === 'count' ? `Count · target ${habit.goal}` : habit.type === 'timer' ? `Timer · ${habit.minutes} min` : 'Checklist'
  const saveNote = async () => {
    const text = noteText.trim()
    if (!text) { onToast('Write a note before saving.'); return }
    const now = new Date().toISOString()
    try {
      if (editingNote) await store.updateHabitNote({ ...editingNote, text, updatedAt: now })
      else await store.addHabitNote({ id: newId(), habitId: habit.id, date: today, text, createdAt: now, updatedAt: now })
      setJournalOpen(false); setEditingNote(null); setNoteText(''); onToast(editingNote ? 'Journal entry updated' : 'Journal entry saved')
    } catch { onToast('Couldn’t save the journal entry.') }
  }
  const openNewNote = () => { setEditingNote(null); setNoteText(''); setJournalOpen(true) }
  const openEditNote = (note: HabitNote) => { setEditingNote(note); setNoteText(note.text); setJournalOpen(true) }
  const archiveOrRestore = async () => {
    try {
      if (habit.archivedAt) {
        if (habit.archiveAtSeasonEnd && season && season.endsAt < today) { setRestoreChoiceOpen(true); return }
        await store.restoreHabit(habit.id, today)
        onToast(habit.archiveAtSeasonEnd && season && season.endsAt < today ? 'Restored as an ongoing habit. You can assign it to a new Season in Edit.' : 'Habit restored')
        onBack()
      } else {
        await store.archiveHabit(habit.id, today)
        onBack()
        toast({ message: `${habit.name} archived`, action: { label: 'Undo', onClick: () => { void store.restoreHabit(habit.id, today).then(() => toast({ message: 'Habit restored' })).catch(() => toast({ message: 'Couldn’t restore that habit.' })) } } })
      }
    } catch { onToast('Couldn’t update this habit. Try again.') }
  }
  const unassign = async () => {
    try {
      await store.unassignHabitFromSeason(habit.id)
      setConfirmUnassign(false)
      onToast('Habit removed from this Season. Its history is unchanged.')
    } catch { onToast('Couldn’t remove this habit from the Season.') }
  }
  const weekStart = data.settings.weekStart
  const weekdays = weekStart === 1 ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S']
  const heatColors: Record<HeatState, string> = { done: 'bg-accent', missed: 'bg-[var(--danger)]', open: 'bg-[color-mix(in_srgb,var(--accent)_24%,var(--surface))]', rest: 'bg-[color-mix(in_srgb,var(--muted)_14%,var(--surface))]', skipped: 'bg-[color-mix(in_srgb,var(--muted)_42%,var(--surface))]', shielded: 'bg-[color-mix(in_srgb,var(--gold)_65%,var(--surface))]', paused: 'bg-[color-mix(in_srgb,var(--muted)_18%,var(--surface))]', unscheduled: 'bg-tint', future: 'bg-transparent' }
  return <div>
    <SubscreenHeading title={habit.name} detail={habit.archivedAt ? 'Archived habit · history preserved' : `${type} · ${scheduleLabel(habit)}`} onBack={onBack} />
    <section className={`${surface} p-5`}>
      <div className="flex items-center gap-4">
        <span className="grid size-16 place-items-center rounded-[22px]" style={{ background: `hsl(${habit.hue} 68% 52% / .14)`, color: `hsl(${habit.hue} 60% var(--lightness))` }}><Icon name={habit.icon as IconName} size={30} /></span>
        <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-[.12em] text-muted">{type}</p><p className="mt-1 text-sm text-muted">{scheduleLabel(habit)} · {habit.timeOfDay === 'anytime' ? 'Anytime' : habit.timeOfDay}</p>{habit.reminder && <p className="mt-1 text-sm text-muted">Reminder · {clock12(habit.reminder)}</p>}</div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-control bg-tint p-3"><p className="text-xs text-muted">Current streak</p><p className="serif mt-1 text-[27px] leading-8 tabular-nums">{!habit.trackStreak ? 'Off' : habit.weeklyTarget ? (metrics.weeklyStreak ? `${metrics.weeklyStreak} wk` : '—') : (metrics.currentStreak ? `${metrics.currentStreak} day${metrics.currentStreak === 1 ? '' : 's'}` : '—')}</p></div>
        <div className="rounded-control bg-tint p-3"><p className="text-xs text-muted">Completion rate</p><p className="serif mt-1 text-[27px] leading-8 tabular-nums">{metrics.completionRate === null ? '—' : `${metrics.completionRate}%`}</p><p className="mt-1 text-[11px] text-muted">{metrics.completionRate === null ? (metrics.eligible ? `Shows after ${habit.weeklyTarget ? 2 : 3} ${metrics.unit}` : 'Building history') : `${metrics.completed} of ${metrics.eligible} ${metrics.unit}`}</p></div>
      </div>
      <p className="mt-3 text-xs text-muted">Rate uses eligible scheduled {metrics.unit}; paused dates are excluded{habit.weeklyTarget ? ' and the current incomplete week is not counted' : ''}.</p>
    </section>
    <div className={`mt-3 grid ${habit.archivedAt ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
      {!habit.archivedAt && <button type="button" onClick={() => onEdit(habit)} className="min-h-12 rounded-control bg-tint text-sm font-semibold">Edit habit</button>}
      <button type="button" onClick={() => void archiveOrRestore()} className={`min-h-12 rounded-control text-sm font-semibold ${habit.archivedAt ? 'bg-ink text-on-ink' : 'bg-tint'}`}>{habit.archivedAt ? (habit.archiveAtSeasonEnd && season && season.endsAt < today ? 'Choose how to restore' : 'Restore habit') : 'Archive habit'}</button>
    </div>
    {(season || habit.intention || habit.cue) && <section className={`${surface} mt-3 space-y-3 p-4`}>
      {season && <div><p className="text-xs text-muted">Season</p><p className="mt-1 font-semibold">{season.name}</p><p className="text-sm text-muted">{rangeLabel(season)} · {habit.archiveAtSeasonEnd ? 'Archives at Season end' : 'Continues afterwards'}</p><button type="button" onClick={() => setConfirmUnassign(true)} className="mt-2 min-h-12 text-sm font-semibold text-danger">Remove from Season</button></div>}
      {habit.intention && <div><p className="text-xs text-muted">Intention</p><p className="mt-1 text-sm">{habit.intention}</p></div>}
      {habit.cue && <div><p className="text-xs text-muted">After I…</p><p className="mt-1 text-sm">{habit.cue}</p></div>}
    </section>}
    <section className="mt-6">
      <div className="mb-3 flex items-end justify-between"><div><h2 className="serif text-[23px] leading-7">Last 12 weeks</h2><p className="mt-1 text-xs text-muted">{weekStart === 1 ? 'Monday' : 'Sunday'} to {weekStart === 1 ? 'Sunday' : 'Saturday'}</p></div><span className="text-xs text-muted">84 days</span></div>
      <div className={`${surface} p-4`}>
        <div className="mb-2 grid grid-cols-[16px_1fr] gap-2"><div className="grid grid-rows-7 items-center text-[9px] text-muted">{weekdays.map((day, i) => <span key={`${day}-${i}`}>{day}</span>)}</div><div role="group" aria-label="Daily habit history for the last 12 weeks" className="grid grid-flow-col grid-rows-7 gap-[3px]">{heat.map((day) => <span key={day.date} role="img" title={day.label} aria-label={day.label} className={`aspect-square min-w-0 rounded-[3px] ${heatColors[day.state]}`} />)}</div></div>
        <div className="flex flex-wrap gap-x-3 gap-y-2 text-[10px] text-muted">{([['done', 'Done'], ['missed', 'Missed'], ['open', 'Open'], ['rest', 'Weekly goal met'], ['skipped', 'Skipped'], ['shielded', 'Shield'], ['paused', 'Paused'], ['unscheduled', 'Off day']] as const).map(([state, label]) => <span key={state} className="flex items-center gap-1"><i className={`size-2 rounded-[2px] ${heatColors[state]}`} />{label}</span>)}</div>
      </div>
    </section>
    <section className="mt-7">
      <div className="mb-3 flex items-center justify-between"><div><h2 className="serif text-[23px] leading-7">Journal</h2><p className="mt-1 text-xs text-muted">Your notes about this habit, kept on this device</p></div><button type="button" onClick={openNewNote} className="grid size-12 place-items-center rounded-full bg-ink text-on-ink" aria-label="Add journal entry"><Icon name="plus" /></button></div>
      {notes.length ? <div className="space-y-2">{notes.map((note) => <article key={note.id} className={`${surface} p-4`}><div className="mb-2 flex items-center justify-between gap-3"><time className="text-xs font-semibold text-muted">{fmtDate(note.date)}</time><div className="flex gap-1"><button type="button" className="min-h-12 px-2 text-xs font-semibold text-accent" onClick={() => openEditNote(note)}>Edit</button><button type="button" className="min-h-12 px-2 text-xs font-semibold text-danger" onClick={() => setDeleteNote(note)}>Delete</button></div></div><p className="whitespace-pre-wrap text-sm leading-6">{note.text}</p></article>)}</div>
        : <div className={`${surface} px-5 py-6 text-center`}><Icon name="journal" size={24} /><p className="mt-2 font-semibold">A space to reflect</p><p className="mt-1 text-sm text-muted">Add a note about what is working, what feels difficult or what you want to remember.</p><button type="button" onClick={openNewNote} className="mt-3 min-h-12 px-3 text-sm font-semibold text-accent">Write the first note</button></div>}
    </section>
    <RestoreChoiceSheet habit={habit} data={data} store={store} open={restoreChoiceOpen} onClose={() => setRestoreChoiceOpen(false)} onRestored={(message) => { onToast(message); onBack() }} />
    <Sheet open={confirmUnassign} onClose={() => setConfirmUnassign(false)} title="Remove from this Season?" size="auto" footer={<div className="flex gap-2"><button type="button" onClick={() => setConfirmUnassign(false)} className="h-12 flex-1 rounded-control bg-tint font-semibold">Keep Season</button><button type="button" onClick={() => void unassign()} className="h-12 flex-1 rounded-control bg-ink font-semibold text-on-ink">Remove</button></div>}>
      <p className="px-5 py-5 text-sm leading-6 text-muted">This disconnects the habit from {season?.name ?? 'the Season'} and clears its temporary end behavior. The habit, completions and journal entries are kept. An already archived habit stays archived.</p>
    </Sheet>
    <Sheet open={journalOpen} onClose={() => setJournalOpen(false)} title={editingNote ? 'Edit journal entry' : 'New journal entry'} footer={<button type="button" onClick={() => void saveNote()} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Save entry</button>}>
      <div className="space-y-3 px-5 py-5"><p className="text-xs text-muted">{editingNote ? fmtDate(editingNote.date) : fmtDate(today)}</p><textarea autoFocus value={noteText} onChange={(event) => setNoteText(event.target.value)} rows={7} maxLength={2000} placeholder="What would you like to remember?" className="w-full resize-y rounded-card bg-surface p-4 text-sm leading-6 outline-none placeholder:text-muted" /><p className="text-right text-xs text-muted">{noteText.length}/2000</p></div>
    </Sheet>
    <Sheet open={!!deleteNote} onClose={() => setDeleteNote(null)} title="Delete journal entry?" size="auto" footer={<div className="flex gap-2"><button type="button" onClick={() => setDeleteNote(null)} className="h-12 flex-1 rounded-control bg-tint font-semibold">Keep it</button><button type="button" onClick={() => { if (deleteNote) void store.deleteHabitNote(deleteNote.id).then(() => onToast('Journal entry deleted')).catch(() => onToast('Couldn’t delete this entry.')); setDeleteNote(null) }} className="h-12 flex-1 rounded-control bg-ink font-semibold text-on-ink">Delete</button></div>}>
      <p className="px-5 py-5 text-sm text-muted">This removes only this journal entry. Your habit history and completions remain unchanged.</p>
    </Sheet>
  </div>
}

function RestoreChoiceSheet({ habit, data, store, open, onClose, onRestored }: { habit: Habit | null; data: Data; store: Store; open: boolean; onClose: () => void; onRestored: (message: string) => void }) {
  const toast = useToast()
  const today = TODAY()
  const [saving, setSaving] = useState(false)
  const availableSeasons = data.seasons.filter((season) => season.endsAt >= today && season.id !== habit?.seasonId).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const restore = async (seasonId?: string) => {
    if (!habit) return
    setSaving(true)
    try {
      if (seasonId) {
        const season = availableSeasons.find((item) => item.id === seasonId)
        await store.restoreHabitToSeason(habit.id, seasonId, today)
        onRestored(`Restored to ${season?.name ?? 'the new Season'}`)
      } else {
        await store.restoreHabit(habit.id, today)
        onRestored('Restored as an ongoing habit')
      }
      onClose()
    } catch (error) {
      toast({ message: error instanceof Error ? error.message : 'Couldn’t restore this habit.' })
    } finally { setSaving(false) }
  }
  return <Sheet open={open && !!habit} onClose={onClose} title="Restore this habit" size="auto">
    <div className="space-y-3 px-5 pb-5 pt-2">
      <p className="text-sm leading-6 text-muted">Its original Season has ended. Keep that Season in the habit’s history, or explicitly move the habit into another active or upcoming Season.</p>
      <button type="button" disabled={saving} onClick={() => void restore()} className="min-h-12 w-full rounded-control bg-ink px-4 text-sm font-semibold text-on-ink">Restore as an ongoing habit</button>
      {availableSeasons.length > 0 ? <div className="space-y-2"><p className="pt-2 text-xs font-semibold uppercase tracking-[.1em] text-muted">Or restore into a new Season</p>{availableSeasons.map((season) => <button key={season.id} type="button" disabled={saving} onClick={() => void restore(season.id)} className="flex min-h-12 w-full items-center justify-between rounded-control bg-tint px-4 text-left text-sm font-semibold"><span className="min-w-0 truncate">{season.name}</span><span className="ml-3 shrink-0 text-xs font-normal text-muted">{season.startsAt > today ? 'Coming up' : 'Active'}</span></button>)}</div> : <p className="pt-2 text-xs text-muted">There are no active or upcoming Seasons to choose from.</p>}
    </div>
  </Sheet>
}

function ArchivedList({ data, store, onBack, onOpen }: { data: Data; store: Store; onBack: () => void; onOpen: (id: string) => void }) {
  const toast = useToast()
  const [restoreChoice, setRestoreChoice] = useState<Habit | null>(null)
  const today = TODAY()
  const archived = data.habits.filter((h) => !!h.archivedAt).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '') || a.order - b.order)
  const restoreDirect = async (habit: Habit) => {
    try { await store.restoreHabit(habit.id, today); toast({ message: `${habit.name} restored` }) }
    catch { toast({ message: 'Couldn’t restore this habit.' }) }
  }
  return <div><SubscreenHeading title="Archived habits" detail={`${archived.length} kept with their history`} onBack={onBack} />
    {!archived.length ? <div className={`${surface} px-5 py-8 text-center`}><Icon name="archive" size={28} /><p className="mt-3 font-semibold">Nothing archived</p><p className="mt-1 text-sm text-muted">When you archive a habit, it will be kept here.</p></div>
      : <div className="space-y-2">{archived.map((habit) => {
        const season = data.seasons.find((item) => item.id === habit.seasonId)
        const needsChoice = !!habit.archiveAtSeasonEnd && !!season && season.endsAt < today
        return <article key={habit.id} className={`${surface} flex min-h-[78px] items-center gap-3 p-3`}><button type="button" onClick={() => onOpen(habit.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className="grid size-11 shrink-0 place-items-center rounded-[15px] bg-tint text-muted"><Icon name={habit.icon as IconName} size={21} /></span><span className="min-w-0 flex-1"><span className="block line-clamp-2 font-semibold">{habit.name}</span><span className="mt-1 block text-xs text-muted">Archived {habit.archivedAt ? fmtDate(habit.archivedAt) : ''}</span></span><Icon name="chevronRight" size={17} /></button><button type="button" onClick={() => needsChoice ? setRestoreChoice(habit) : void restoreDirect(habit)} className="min-h-12 rounded-control bg-tint px-3 text-xs font-semibold">{needsChoice ? 'Choose restore' : 'Restore'}</button></article>
      })}</div>}
    <RestoreChoiceSheet habit={restoreChoice} data={data} store={store} open={!!restoreChoice} onClose={() => setRestoreChoice(null)} onRestored={(message) => { toast({ message }); setRestoreChoice(null) }} />
  </div>
}

function SeasonCard({ season, data, today, onOpen }: { season: Season; data: Data; today: DateKey; onOpen: () => void }) {
  const progress = seasonProgress(season.id, data, today)
  const attached = season.habitIds.length
  const percent = today < season.startsAt ? 0 : today > season.endsAt ? 100 : Math.min(100, Math.round((Math.max(0, Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${season.startsAt}T12:00:00`).getTime()) / 86400000) + 1) / seasonDayCount(season.startsAt, season.endsAt)) * 100))
  return <button type="button" onClick={onOpen} className={`${surface} w-full overflow-hidden p-4 text-left transition-transform active:scale-[.99]`}>
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[.1em] text-accent">{seasonDayLabel(season.startsAt, season.endsAt, today)}</p><h3 className="serif mt-1 line-clamp-2 text-[23px] leading-7">{season.name}</h3><p className="mt-1 text-xs text-muted">{rangeLabel(season)}</p></div><span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-tint text-accent"><Icon name="calendar" /></span></div>
    {season.intention && <p className="mt-3 line-clamp-2 text-sm text-muted">{season.intention}</p>}
    <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-tint"><div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} /></div>
    <div className="mt-2 flex items-center justify-between text-xs text-muted"><span>{attached} {attached === 1 ? 'habit' : 'habits'}</span><span>{progress.scheduled ? `${progress.done}/${progress.scheduled} completions` : 'No scheduled activity yet'}</span></div>
  </button>
}

function SeasonsList({ data, onCreate, onOpen }: { data: Data; onCreate: () => void; onOpen: (id: string) => void }) {
  const today = TODAY()
  const sorted = [...data.seasons].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const active = sorted.filter((s) => s.startsAt <= today && s.endsAt >= today).sort((a, b) => b.startsAt.localeCompare(a.startsAt))
  const upcoming = sorted.filter((s) => s.startsAt > today).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const past = sorted.filter((s) => s.endsAt < today).sort((a, b) => b.endsAt.localeCompare(a.endsAt))
  const group = (title: string, seasons: Season[]) => seasons.length ? <section className="mt-6" key={title}><h2 className="mb-3 text-xs font-semibold uppercase tracking-[.12em] text-muted">{title}</h2><div className="space-y-3">{seasons.map((season) => <SeasonCard key={season.id} season={season} data={data} today={today} onOpen={() => onOpen(season.id)} />)}</div></section> : null
  return <>
    <div className="mt-5 flex items-center justify-between"><div><p className="text-sm text-muted">Periods for focused growth</p></div><button type="button" onClick={onCreate} className="flex min-h-12 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-on-ink"><Icon name="plus" size={17} />Create Season</button></div>
    {data.seasons.length ? <>{group('Active now', active)}{group('Coming up', upcoming)}{group('Past Seasons', past)}</> : <EmptyState title="Choose a season to focus on" body="A Season is a period you define for a focused set of habits. It can last a week, a month or any length that makes sense to you." action="Create a Season" onAction={onCreate} />}
  </>
}

function SeasonEditor({ open, onClose, store, existing, data, onSaved }: { open: boolean; onClose: () => void; store: Store; existing: Season | null; data: Data; onSaved: (id: string) => void }) {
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

function SeasonDetail({ season, data, store, onBack, onEdit, onCreateTemporary, onToast }: { season: Season; data: Data; store: Store; onBack: () => void; onEdit: (season: Season) => void; onCreateTemporary: (seasonId: string) => void; onToast: (message: string) => void }) {
  const today = TODAY()
  const [closeout, setCloseout] = useState(false)
  const [confirmAction, setConfirmAction] = useState<'remove' | 'end' | null>(null)
  const status = season.startsAt > today ? 'upcoming' : season.endsAt < today ? 'past' : 'active'
  const totalDays = seasonDayCount(season.startsAt, season.endsAt)
  const progress = seasonProgress(season.id, data, today)
  const members = data.habits.filter((habit) => habit.seasonId === season.id).sort((a, b) => a.order - b.order)
  const currentDay = status === 'upcoming' ? 0 : status === 'past' ? totalDays : Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${season.startsAt}T12:00:00`).getTime()) / 86400000) + 1
  useEffect(() => { if (status === 'past' && !season.closeoutSeenAt) setCloseout(true) }, [status, season.closeoutSeenAt, season.id])
  const acknowledge = async () => {
    try { await store.acknowledgeSeasonCloseout(season.id, today); setCloseout(false) } catch { onToast('Couldn’t save this close-out yet.') }
  }
  const applyConfirm = async () => {
    try {
      if (confirmAction === 'remove') await store.removeUpcomingSeason(season.id, today)
      if (confirmAction === 'end') await store.updateSeasonAndReconcile({ ...season, endsAt: today }, today)
      onToast(confirmAction === 'remove' ? 'Upcoming Season removed' : 'Season ended today')
      setConfirmAction(null); onBack()
    } catch (error) { onToast(error instanceof Error ? error.message : 'Couldn’t update this Season.'); setConfirmAction(null) }
  }
  const progressPercent = status === 'upcoming' ? 0 : Math.round(Math.min(100, currentDay / totalDays * 100))
  return <div>
    <SubscreenHeading title={season.name} detail={rangeLabel(season)} onBack={onBack} action={<button type="button" onClick={() => onEdit(season)} className="min-h-12 px-2 text-sm font-semibold text-accent">Edit</button>} />
    <section className="overflow-hidden rounded-[28px] bg-ink p-5 text-on-ink">
      <p className="text-xs font-semibold uppercase tracking-[.14em] opacity-70">{status === 'past' ? 'Season complete' : status === 'upcoming' ? 'A new chapter is coming' : 'Your focus, in motion'}</p>
      <p className="serif mt-3 text-[34px] leading-10">{seasonDayLabel(season.startsAt, season.endsAt, today)}</p>
      <p className="mt-2 text-sm opacity-75">{rangeLabel(season)} · {totalDays} days</p>
      <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-accent" style={{ width: `${progressPercent}%` }} /></div>
      {season.intention && <p className="mt-5 text-sm leading-6 opacity-85">{season.intention}</p>}
    </section>
    <section className="mt-4 grid grid-cols-2 gap-3"><div className={`${surface} p-4`}><p className="text-xs text-muted">Habits</p><p className="serif mt-1 text-[27px] leading-8 tabular-nums">{members.length}</p></div><div className={`${surface} p-4`}><p className="text-xs text-muted">Completions</p><p className="serif mt-1 text-[27px] leading-8 tabular-nums">{progress.done}</p><p className="mt-1 text-[11px] text-muted">of {progress.scheduled} scheduled</p></div></section>
    <section className="mt-7"><div className="mb-3 flex items-center justify-between"><div><h2 className="serif text-[23px] leading-7">Included habits</h2><p className="mt-1 text-xs text-muted">{members.length} linked to this Season</p></div><button type="button" onClick={() => onEdit(season)} className="min-h-12 px-2 text-sm font-semibold text-accent">Manage</button></div>
      {members.length ? <div className="space-y-2">{members.map((habit) => <article key={habit.id} className={`${surface} flex items-center gap-3 p-3`}><span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-tint"><Icon name={habit.icon as IconName} size={20} /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{habit.name}</p><p className="mt-0.5 text-xs text-muted">{habit.archivedAt ? 'Archived · history kept' : habit.archiveAtSeasonEnd ? 'Temporary · archives after Season' : 'Continues after Season'}</p></div>{habit.archivedAt && <span className="rounded-full bg-tint px-2 py-1 text-[10px] text-muted">Archived</span>}</article>)}</div>
        : <div className={`${surface} px-5 py-6 text-center`}><p className="font-semibold">A Season takes shape with habits</p><p className="mt-1 text-sm text-muted">Attach habits that already matter, or create one just for this period.</p></div>}
    </section>
    {status !== 'past' && <div className="mt-5 grid gap-2"><button type="button" onClick={() => onEdit(season)} className="h-14 rounded-control bg-tint font-semibold">Add or manage existing habits</button><button type="button" onClick={() => onCreateTemporary(season.id)} className="h-14 rounded-control bg-ink font-semibold text-on-ink">Create a temporary habit</button></div>}
    {status === 'active' && <button type="button" onClick={() => setConfirmAction('end')} className="mt-5 min-h-12 w-full rounded-control bg-tint text-sm font-semibold">End Season today</button>}
    {status === 'upcoming' && <button type="button" onClick={() => setConfirmAction('remove')} className="mt-5 min-h-12 w-full rounded-control bg-tint text-sm font-semibold text-danger">Remove upcoming Season</button>}
    <Sheet open={closeout} onClose={() => void acknowledge()} title="Your Season is complete" size="auto" footer={<button type="button" onClick={() => void acknowledge()} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Review my Season</button>}>
      <div className="px-5 pb-5 pt-2"><div className="mx-auto grid size-16 place-items-center rounded-full bg-tint text-accent"><Icon name="check" size={30} /></div><h3 className="serif mt-4 text-center text-[26px] leading-8">{season.name}</h3><p className="mt-2 text-center text-sm leading-6 text-muted">You reached the end of this Season. Your habit history remains here, and temporary habits have been archived where appropriate.</p><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-control bg-tint p-3 text-center"><p className="serif text-2xl tabular-nums">{members.length}</p><p className="text-xs text-muted">Habits included</p></div><div className="rounded-control bg-tint p-3 text-center"><p className="serif text-2xl tabular-nums">{progress.done}</p><p className="text-xs text-muted">Completions</p></div></div><p className="mt-3 text-center text-xs text-muted">This is a Season close-out, not a badge award.</p></div>
    </Sheet>
    <Sheet open={!!confirmAction} onClose={() => setConfirmAction(null)} title={confirmAction === 'remove' ? 'Remove this Season?' : 'End this Season today?'} size="auto" footer={<div className="flex gap-2"><button type="button" onClick={() => setConfirmAction(null)} className="h-12 flex-1 rounded-control bg-tint font-semibold">Cancel</button><button type="button" onClick={() => void applyConfirm()} className="h-12 flex-1 rounded-control bg-ink font-semibold text-on-ink">{confirmAction === 'remove' ? 'Remove Season' : 'End today'}</button></div>}><p className="px-5 py-5 text-sm leading-6 text-muted">{confirmAction === 'remove' ? 'This removes only the upcoming Season. Its habits remain and are detached from it. Active and past Season history cannot be removed.' : 'The Season end date becomes today. Temporary habits will be archived after today, while ongoing habits remain active.'}</p></Sheet>
  </div>
}

function clock12(t: string) {
  const [h, m] = t.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return t
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function HabitsScreen({ onCreate, onEdit, store, onCreateTemporary, progress, todayLabel, onSubpage, openHabitId, onOpenedHabit, startOnSeasons, onOpenedSeasons, startOnArchived, onOpenedArchived }: {
  onCreate: () => void; onEdit: (habit: Habit) => void; store: Store; onCreateTemporary: (seasonId: string) => void
  progress?: HeaderProgress; todayLabel?: string
  /** Tells the shell when a detail screen is open, so the floating Add button can step aside. */
  onSubpage?: (open: boolean) => void
  /** Open this habit's detail on arrival (from a Progress bar). */
  openHabitId?: string | null
  onOpenedHabit?: () => void
  /** Open on the Seasons list on arrival (from You). */
  startOnSeasons?: boolean
  onOpenedSeasons?: () => void
  /** Open on the Archived habits page on arrival (from You). */
  startOnArchived?: boolean
  onOpenedArchived?: () => void
}) {
  const { data } = useStore(store)
  const toast = useToast()
  const reduced = useReducedMotion()
  const [segment, setSegment] = useState<Segment>(startOnSeasons ? 'seasons' : 'habits')
  const segmentRefs = useRef<Record<Segment, HTMLButtonElement | null>>({ habits: null, seasons: null })
  const handleSegmentKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const order: Segment[] = ['habits', 'seasons']
    const current = order.indexOf(segment)
    let next = current
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % order.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current + order.length - 1) % order.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = order.length - 1
    else return
    event.preventDefault()
    const nextSegment = order[next]
    setSegment(nextSegment)
    segmentRefs.current[nextSegment]?.focus()
  }
  useEffect(() => { if (startOnSeasons) onOpenedSeasons?.() }, [startOnSeasons, onOpenedSeasons])
  useEffect(() => { if (startOnArchived) onOpenedArchived?.() }, [startOnArchived, onOpenedArchived])
  const [page, setPage] = useState<Page>(() => openHabitId ? { kind: 'habit', id: openHabitId } : startOnArchived ? { kind: 'archived' } : { kind: 'list' })
  useEffect(() => { if (openHabitId) onOpenedHabit?.() }, [openHabitId, onOpenedHabit])
  const [seasonEditorOpen, setSeasonEditorOpen] = useState(false)
  const [editingSeason, setEditingSeason] = useState<Season | null>(null)
  const selectedHabit = page.kind === 'habit' ? data.habits.find((h) => h.id === page.id) : undefined
  const selectedSeason = page.kind === 'season' ? data.seasons.find((s) => s.id === page.id) : undefined
  const closePage = () => setPage({ kind: 'list' })
  const openHabit = (id: string) => id === '__archived__' ? setPage({ kind: 'archived' }) : setPage({ kind: 'habit', id })
  const openSeasonEditor = (season: Season | null) => { setEditingSeason(season); setSeasonEditorOpen(true) }
  const showToast = (message: string) => toast({ message })
  const inSubpage = page.kind !== 'list'
  useEffect(() => { onSubpage?.(inSubpage); return () => onSubpage?.(false) }, [inSubpage, onSubpage])
  useBackLayer(inSubpage, closePage)
  useEffect(() => { if (page.kind === 'habit' && !selectedHabit) setPage({ kind: 'list' }) }, [page, selectedHabit])
  useEffect(() => { if (page.kind === 'season' && !selectedSeason) setPage({ kind: 'list' }) }, [page, selectedSeason])

  return <Screen id="habits">
    <AnimatePresence mode="wait" initial={false}>
      {page.kind === 'list' && <m.div key="list" initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .25 }}>
        <ScreenHeader title="Habits" subline={`${data.habits.filter((h) => !h.archivedAt).length} active${todayLabel ? ` · ${todayLabel}` : ''}`} progress={progress} />
        <div className="mt-5 grid grid-cols-2 rounded-full bg-tint p-1" role="tablist" aria-label="Habits sections">
          {(['habits', 'seasons'] as Segment[]).map((item) => <button key={item} ref={(node) => { segmentRefs.current[item] = node }} id={`habits-tab-${item}`} type="button" role="tab" aria-selected={segment === item} aria-controls={`habits-tabpanel-${item}`} tabIndex={segment === item ? 0 : -1} onKeyDown={handleSegmentKeyDown} onClick={() => setSegment(item)} className="relative min-h-12 rounded-full text-sm font-semibold capitalize">
            {segment === item && <m.span layoutId="habits-segment" className="absolute inset-0 rounded-full bg-surface shadow-[0_1px_6px_rgb(15_27_51/0.1)]" transition={{ type: 'spring', stiffness: 450, damping: 35 }} />}
            <span className={`relative z-10 ${segment === item ? 'text-ink' : 'text-muted'}`}>{item}</span>
          </button>)}
        </div>
        <AnimatePresence mode="wait" initial={false}><m.div key={segment} role="tabpanel" id={`habits-tabpanel-${segment}`} aria-labelledby={`habits-tab-${segment}`} tabIndex={0} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -3 }} transition={{ duration: .2 }}>
          {segment === 'habits' ? <HabitList data={data} store={store} onOpen={openHabit} onEdit={onEdit} onCreate={onCreate} /> : <SeasonsList data={data} onCreate={() => openSeasonEditor(null)} onOpen={(id) => setPage({ kind: 'season', id })} />}
        </m.div></AnimatePresence>
        <div aria-hidden="true" className="h-28" />
      </m.div>}
      {page.kind === 'habit' && selectedHabit && <m.div key={`habit-${selectedHabit.id}`} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 22 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: -16 }} transition={{ duration: .28 }}>
        <HabitDetail habit={selectedHabit} data={data} store={store} onBack={closePage} onEdit={onEdit} onToast={showToast} />
      </m.div>}
      {page.kind === 'archived' && <m.div key="archived" initial={reduced ? { opacity: 0 } : { opacity: 0, x: 22 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: .25 }}><ArchivedList data={data} store={store} onBack={closePage} onOpen={(id) => setPage({ kind: 'habit', id })} /></m.div>}
      {page.kind === 'season' && selectedSeason && <m.div key={`season-${selectedSeason.id}`} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 22 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: -16 }} transition={{ duration: .28 }}>
        <SeasonDetail season={selectedSeason} data={data} store={store} onBack={closePage} onEdit={openSeasonEditor} onCreateTemporary={onCreateTemporary} onToast={showToast} />
      </m.div>}
    </AnimatePresence>
    <SeasonEditor open={seasonEditorOpen} onClose={() => setSeasonEditorOpen(false)} store={store} existing={editingSeason} data={data} onSaved={(id) => { setSegment('seasons'); setPage({ kind: 'season', id }) }} />
  </Screen>
}
