import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, Reorder, m, useDragControls, useReducedMotion } from 'motion/react'
import { Sheet } from '../../components/Sheet'
import { Icon, HABIT_ICON_NAMES, type HabitIconName, type IconName } from '../../icons'
import { dow, toKey } from '../../domain/dates'
import type { ChecklistItem, DateKey, Habit, HabitType, Season, TimeOfDay } from '../../domain/types'
import { useToast } from '../../components/Toast'
import { useStore, type Store } from '../../state/store'
import { spring } from '../../motion/tokens'

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const SUGGESTIONS = ['Read 10 pages', 'Drink water', 'Walk 20 minutes', 'Journal']
const HUES = [205, 174, 148, 34, 12, 270, 330, 48, 220, 95]
type ScheduleMode = 'derived' | 'every' | 'weekdays' | 'custom' | 'weekly'
type DaySet = 'all' | number[]
type DraftItem = Pick<ChecklistItem, 'id' | 'name' | 'createdAt' | 'order'> & {
  days: DaySet
  archivedAt?: string
  scheduleHistory?: ChecklistItem['scheduleHistory']
  scheduleUpdatedAt?: string
}
type Draft = {
  name: string
  type: HabitType
  goal: number
  minutes: number
  timerMode: 'countdown' | 'stopwatch'
  items: DraftItem[]
  scheduleMode: ScheduleMode
  days: number[]
  weeklyTarget: number
  timeOfDay: TimeOfDay
  reminderEnabled: boolean
  reminderHour: number
  reminderMinute: number
  reminderMeridiem: 'AM' | 'PM'
  icon: HabitIconName
  hue: number
  allowedMisses: 0 | 1 | 2
  trackStreak: boolean
  intention: string
  cue: string
  seasonId: string
  archiveAtSeasonEnd: boolean
}

function makeId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `h-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function parseTime(value?: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? '')
  if (!match) return { hour: 8, minute: 0, meridiem: 'AM' as const }
  const raw = Number(match[1])
  return { hour: raw % 12 || 12, minute: Number(match[2]), meridiem: raw < 12 ? 'AM' as const : 'PM' as const }
}

function timeTo24(hour: number, minute: number, meridiem: 'AM' | 'PM') {
  const h = hour % 12 + (meridiem === 'PM' ? 12 : 0)
  return `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function suggestedIcon(name: string): HabitIconName {
  const n = name.toLowerCase()
  if (/water|drink|hydrate/.test(n)) return 'drop'
  if (/read|book|page/.test(n)) return 'book'
  if (/walk|run|jog/.test(n)) return /walk/.test(n) ? 'walking' : 'running'
  if (/workout|gym|weight|lift/.test(n)) return 'dumbbell'
  if (/write|journal|diary/.test(n)) return 'journal'
  if (/sleep|bed/.test(n)) return 'sleep'
  if (/meditat|mindful|breathe/.test(n)) return 'meditation'
  if (/code|program/.test(n)) return 'code'
  if (/study|learn|course/.test(n)) return 'graduation'
  if (/clean|tidy/.test(n)) return 'broom'
  if (/music|piano|guitar/.test(n)) return 'music'
  if (/plant|garden|green/.test(n)) return 'plant'
  if (/stretch|yoga/.test(n)) return 'yoga'
  if (/coffee/.test(n)) return 'coffee'
  return 'sparkles'
}

function scheduleModeFrom(habit: Habit | null | undefined): ScheduleMode {
  if (habit?.weeklyTarget) return 'weekly'
  if (habit?.type === 'checklist' && habit.daysMode === 'derived') return 'derived'
  if (!habit || habit.days.length === 7) return 'every'
  if ([1, 2, 3, 4, 5].every((d) => habit.days.includes(d)) && habit.days.length === 5) return 'weekdays'
  return 'custom'
}

function makeDraft(habit: Habit | null): Draft {
  const reminder = parseTime(habit?.reminder)
  return {
    name: habit?.name ?? '', type: habit?.type ?? 'done', goal: habit?.goal ?? 8,
    minutes: habit?.minutes ?? 25, timerMode: habit?.timerMode ?? 'countdown',
    items: habit?.items.filter((item) => !item.archivedAt).map((item) => ({ ...item, days: Array.isArray(item.days) ? [...item.days] : 'all' })) ?? [],
    scheduleMode: scheduleModeFrom(habit), days: habit?.days?.length ? [...habit.days] : [0, 1, 2, 3, 4, 5, 6],
    weeklyTarget: habit?.weeklyTarget ?? 3, timeOfDay: habit?.timeOfDay ?? 'anytime', reminderEnabled: !!habit?.reminder,
    reminderHour: reminder.hour, reminderMinute: reminder.minute, reminderMeridiem: reminder.meridiem,
    icon: (HABIT_ICON_NAMES as readonly string[]).includes(habit?.icon ?? '') ? habit!.icon as HabitIconName : suggestedIcon(habit?.name ?? ''),
    hue: habit?.hue ?? 205, allowedMisses: habit?.allowedMisses ?? 0, trackStreak: habit?.trackStreak ?? true,
    intention: habit?.intention ?? '', cue: habit?.cue ?? '', seasonId: habit?.seasonId ?? '',
    archiveAtSeasonEnd: habit?.archiveAtSeasonEnd ?? false,
  }
}

function sameDays(a: DaySet, b: DaySet) {
  if (a === 'all' || b === 'all') return a === b
  return a.length === b.length && [...a].sort().every((n, i) => n === [...b].sort()[i])
}

function buildHabit(draft: Draft, existing: Habit | null, today: string, order: number): Habit {
  const days = draft.scheduleMode === 'every' || draft.scheduleMode === 'weekly' || draft.scheduleMode === 'derived' ? [0, 1, 2, 3, 4, 5, 6]
    : draft.scheduleMode === 'weekdays' ? [1, 2, 3, 4, 5] : [...draft.days].sort()

  const items: ChecklistItem[] = []
  if (draft.type === 'checklist') {
    const chosen = draft.items.map((item, index) => {
      const previous = existing?.items.find((old) => old.id === item.id)
      const changed = previous && !sameDays(previous.days, item.days)
      const scheduleHistory = [...(previous?.scheduleHistory ?? [])]
      if (changed && previous) {
        const from = previous.scheduleUpdatedAt ?? previous.createdAt
        if (from < today) scheduleHistory.push({ from, until: today, days: previous.days })
      }
      const next: ChecklistItem = {
        id: previous?.id ?? item.id, name: item.name.trim(), days: item.days === 'all' ? 'all' : [...item.days],
        createdAt: previous?.createdAt ?? item.createdAt ?? today, order: index,
        ...(previous?.archivedAt ? { archivedAt: undefined } : {}),
        ...(scheduleHistory.length ? { scheduleHistory } : {}),
        ...((changed || previous?.scheduleUpdatedAt) ? { scheduleUpdatedAt: changed ? today : previous?.scheduleUpdatedAt } : {}),
      }
      return next
    }).filter((item) => item.name)
    const chosenIds = new Set(chosen.map((item) => item.id))
    const archived = (existing?.items ?? []).filter((item) => !chosenIds.has(item.id)).map((item) => item.archivedAt ? item : { ...item, archivedAt: today })
    items.push(...chosen, ...archived)
  } else if (existing) items.push(...existing.items)

  return {
    id: existing?.id ?? makeId(), name: draft.name.trim(), type: draft.type, days,
    daysMode: draft.type === 'checklist' && draft.scheduleMode === 'derived' ? 'derived' : 'set',
    ...(draft.scheduleMode === 'weekly' ? { weeklyTarget: Math.max(1, Math.min(7, draft.weeklyTarget)) } : {}),
    goal: Math.max(1, Math.min(999, Math.round(draft.goal || 1))),
    minutes: Math.max(1, Math.min(1440, Math.round(draft.minutes || 1))), timerMode: draft.timerMode,
    items, timeOfDay: draft.timeOfDay,
    ...(draft.reminderEnabled ? { reminder: timeTo24(draft.reminderHour, draft.reminderMinute, draft.reminderMeridiem) } : {}),
    icon: draft.icon, hue: draft.hue, createdAt: existing?.createdAt ?? today,
    ...(existing?.archivedAt ? { archivedAt: existing.archivedAt } : {}),
    ...(existing?.endsAt ? { endsAt: existing.endsAt } : {}),
    allowedMisses: draft.allowedMisses, trackStreak: draft.trackStreak,
    ...(draft.seasonId ? { seasonId: draft.seasonId, archiveAtSeasonEnd: draft.archiveAtSeasonEnd } : { archiveAtSeasonEnd: false }),
    ...(draft.archiveAtSeasonEnd && existing?.seasonAutoArchive ? { seasonAutoArchive: existing.seasonAutoArchive } : {}),
    ...(draft.intention.trim() ? { intention: draft.intention.trim() } : {}),
    ...(draft.cue.trim() ? { cue: draft.cue.trim() } : {}), order: existing?.order ?? order,
  }
}

function itemScheduleLabel(days: DaySet) {
  if (days === 'all') return 'Every day'
  if ([1, 2, 3, 4, 5].every((d) => days.includes(d)) && days.length === 5) return 'Weekdays'
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekend'
  return days.length ? days.map((d) => DAY_NAMES[d].slice(0, 3)).join(', ') : 'No days'
}

function WheelColumn<T extends string | number>({ label, values, value, onChange, format = String }: {
  label: string; values: T[]; value: T; onChange: (v: T) => void; format?: (v: T) => string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<T | null>(null)
  useEffect(() => {
    const index = values.indexOf(value)
    if (ref.current && index >= 0 && last.current !== value) {
      const top = index * 48
      if (typeof ref.current.scrollTo === 'function') ref.current.scrollTo({ top, behavior: last.current === null ? 'auto' : 'smooth' })
      else ref.current.scrollTop = top
    }
    last.current = value
  }, [value, values])
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-2 text-center text-xs font-medium text-muted">{label}</p>
      <div ref={ref} role="listbox" aria-label={label} onScroll={(event) => {
        const index = Math.max(0, Math.min(values.length - 1, Math.round(event.currentTarget.scrollTop / 48)))
        if (values[index] !== value) onChange(values[index])
      }} className="h-36 snap-y snap-mandatory overflow-y-auto rounded-control bg-tint py-12 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {values.map((v) => (
          <button type="button" role="option" aria-selected={v === value} key={String(v)} onClick={() => onChange(v)}
            className={`flex h-12 w-full snap-center items-center justify-center text-[17px] tabular-nums ${v === value ? 'font-semibold text-ink' : 'text-muted'}`}>{format(v)}</button>
        ))}
      </div>
    </div>
  )
}

function ChecklistEditor({ draft, setDraft, today }: { draft: Draft; setDraft: (update: (d: Draft) => Draft) => void; today: string }) {
  const [newItem, setNewItem] = useState('')
  const [previewDay, setPreviewDay] = useState(dow(today))
  const add = () => {
    const name = newItem.trim()
    if (!name) return
    setDraft((d) => ({ ...d, items: [...d.items, { id: makeId(), name, days: 'all', createdAt: today, order: d.items.length }] }))
    setNewItem('')
  }
  const cycleDays = (item: DraftItem) => {
    const current = item.days
    const next: DaySet = current === 'all' ? [1, 2, 3, 4, 5]
      : sameDays(current, [1, 2, 3, 4, 5]) ? [0, 6]
      : sameDays(current, [0, 6]) ? [1, 3, 5] : 'all'
    setDraft((d) => ({ ...d, items: d.items.map((x) => x.id === item.id ? { ...x, days: next } : x) }))
  }
  const toggleDay = (item: DraftItem, day: number) => {
    const days = item.days === 'all' ? [day] : item.days.includes(day) ? item.days.filter((d) => d !== day) : [...item.days, day]
    setDraft((d) => ({ ...d, items: d.items.map((x) => x.id === item.id ? { ...x, days } : x) }))
  }
  const moveItem = (item: DraftItem, delta: number) => setDraft((d) => {
    const from = d.items.findIndex((x) => x.id === item.id)
    const to = Math.max(0, Math.min(d.items.length - 1, from + delta))
    if (from < 0 || from === to) return d
    const items = [...d.items]
    const [moved] = items.splice(from, 1)
    items.splice(to, 0, moved)
    return { ...d, items: items.map((x, order) => ({ ...x, order })) }
  })
  return (
    <div className="mt-4 rounded-card bg-tint p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">Checklist items</p>
        <p className="text-xs text-muted">Preview day</p>
      </div>
      <div className="mb-2 grid grid-cols-4 gap-2" aria-label="Preview weekday">
        {WEEK_ORDER.map((day, i) => <button key={day} type="button" aria-pressed={previewDay === day} onClick={() => setPreviewDay(day)}
          className={`grid size-12 place-items-center rounded-full text-xs font-semibold ${previewDay === day ? 'bg-ink text-on-ink' : 'bg-surface text-muted'}`}>{DAY_LABELS[i]}</button>)}
      </div>
      {previewDay !== 1 && <div className="mb-3 flex justify-end"><button type="button" onClick={() => setDraft((d) => ({ ...d, items: d.items.map((item) => {
        const monday = item.days === 'all' || item.days.includes(1)
        const days = item.days === 'all' ? [0, 1, 2, 3, 4, 5, 6] : [...item.days]
        const next = monday ? [...new Set([...days, previewDay])] : days.filter((day) => day !== previewDay)
        return { ...item, days: next.length === 7 ? 'all' : next.sort((a, b) => a - b) }
      }) }))} className="min-h-12 px-2 text-xs font-semibold text-accent">Same as Monday</button></div>}
      <Reorder.Group aria-label="Checklist items, drag to reorder" axis="y" values={draft.items} onReorder={(items) => setDraft((d) => ({ ...d, items: items.map((item, order) => ({ ...item, order })) }))} className="space-y-3">
        {draft.items.map((item) => {
          const applies = item.days === 'all' || item.days.includes(previewDay)
          return <ChecklistReorderItem key={item.id} item={item} applies={applies}
            onName={(name) => setDraft((d) => ({ ...d, items: d.items.map((x) => x.id === item.id ? { ...x, name } : x) }))}
            onCycle={() => cycleDays(item)} onRemove={() => setDraft((d) => ({ ...d, items: d.items.filter((x) => x.id !== item.id) }))}
            onToggleDay={(day) => toggleDay(item, day)} onMove={(delta) => moveItem(item, delta)} />
        })}
      </Reorder.Group>
      <div className="mt-3 flex gap-2">
        <input value={newItem} onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
          aria-label="New checklist item" placeholder="Add an item" maxLength={80} className="h-12 min-w-0 flex-1 rounded-control bg-surface px-3 text-sm outline-none placeholder:text-muted" />
        <button type="button" onClick={add} disabled={!newItem.trim()} className="grid size-12 shrink-0 place-items-center rounded-control bg-ink text-on-ink disabled:opacity-40" aria-label="Add checklist item"><Icon name="plus" /></button>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted">Tap a schedule to cycle through Every day, Weekdays, Weekend and a custom set of days. Use the weekday chips to fine-tune it.</p>
    </div>
  )
}

function ChecklistReorderItem({ item, applies, onName, onCycle, onRemove, onToggleDay, onMove }: {
  item: DraftItem; applies: boolean; onName: (name: string) => void; onCycle: () => void; onRemove: () => void;
  onToggleDay: (day: number) => void; onMove: (delta: number) => void
}) {
  const controls = useDragControls()
  // Keep the array narrowing outside JSX callbacks; TypeScript cannot preserve
  // the union narrowing of item.days inside the map callback below.
  const selectedDays: number[] = item.days === 'all' ? [] : item.days
  const showDayPicker = item.days !== 'all' && !sameDays(item.days, [1, 2, 3, 4, 5]) && !sameDays(item.days, [0, 6])
  return <Reorder.Item value={item} dragListener={false} dragControls={controls}
    className={`rounded-control bg-surface p-3 transition-opacity ${applies ? '' : 'opacity-45'}`}>
    <div className="flex items-center gap-2">
      <button type="button" aria-label={`Reorder ${item.name || 'checklist item'}; use up and down arrow keys`} aria-keyshortcuts="ArrowUp ArrowDown"
        onPointerDown={(event) => controls.start(event)} onKeyDown={(event) => {
          if (event.key === 'ArrowUp') { event.preventDefault(); onMove(-1) }
          if (event.key === 'ArrowDown') { event.preventDefault(); onMove(1) }
        }} className="grid size-12 shrink-0 touch-none place-items-center text-muted"><Icon name="grip" size={17} /></button>
      <input aria-label="Checklist item name" value={item.name} maxLength={80} onChange={(e) => onName(e.target.value)}
        className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
      <button type="button" onClick={onCycle} aria-label={`Change schedule for ${item.name || 'item'}`} className="shrink-0 rounded-full bg-tint px-3 py-2 text-xs font-medium text-accent">{itemScheduleLabel(item.days)}</button>
      <button type="button" aria-label={`Remove ${item.name || 'item'}`} onClick={onRemove} className="grid size-12 shrink-0 place-items-center text-muted"><Icon name="close" size={17} /></button>
    </div>
    {showDayPicker && (
      <div className="mt-2 grid grid-cols-4 gap-2" aria-label={`Days for ${item.name}`}>
        {WEEK_ORDER.map((day, i) => <button type="button" key={day} aria-pressed={selectedDays.includes(day)} onClick={() => onToggleDay(day)}
          disabled={selectedDays.length === 1 && selectedDays.includes(day)} className={`grid size-12 place-items-center rounded-full text-xs font-semibold disabled:opacity-45 ${selectedDays.includes(day) ? 'bg-accent text-white' : 'bg-tint text-muted'}`}>{DAY_LABELS[i]}</button>)}
      </div>
    )}
  </Reorder.Item>
}

function FieldLabel({ children }: { children: ReactNode }) { return <p className="mb-2 text-sm font-semibold">{children}</p> }

const TYPE_OPTIONS: { type: HabitType; title: string; desc: string; icon: IconName }[] = [
  { type: 'done', title: 'Done or not', desc: 'A simple daily check', icon: 'check' },
  { type: 'count', title: 'Count', desc: 'Reach a number', icon: 'plus' },
  { type: 'timer', title: 'Timer', desc: 'Spend focused time', icon: 'timer' },
  { type: 'checklist', title: 'Checklist', desc: 'Complete a few steps', icon: 'list' },
]
const TIMES: { value: TimeOfDay; title: string; subtitle: string }[] = [
  { value: 'anytime', title: 'Anytime', subtitle: 'No fixed block' },
  { value: 'morning', title: 'Morning', subtitle: 'Start of your day' },
  { value: 'afternoon', title: 'Afternoon', subtitle: 'Middle of your day' },
  { value: 'evening', title: 'Evening', subtitle: 'Wind down' },
]
const STEP_LABELS = ['What is it?', 'How do you track it?', 'How often?', 'When?', 'Make it yours']

export function AddHabitSheet({ open, onClose, store, habit, onViewHabits, initialSeasonId = '' }: {
  open: boolean; onClose: () => void; store: Store; habit: Habit | null; onViewHabits: () => void; initialSeasonId?: string
}) {
  const toast = useToast()
  const reduced = useReducedMotion()
  const { data } = useStore(store)
  const today = toKey(new Date())
  const [draft, setDraft] = useState<Draft>(() => makeDraft(habit))
  const [step, setStep] = useState(1)
  const [editOverview, setEditOverview] = useState(!!habit)
  const [moreOpen, setMoreOpen] = useState(false)
  const [error, setError] = useState('')
  const [keyboardOpen, setKeyboardOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const nextDraft = makeDraft(habit)
    if (!habit && initialSeasonId) { nextDraft.seasonId = initialSeasonId; nextDraft.archiveAtSeasonEnd = true }
    setDraft(nextDraft)
    setStep(1)
    setEditOverview(!!habit)
    setMoreOpen(false)
    setError('')
  }, [open, habit?.id, initialSeasonId])

  useEffect(() => {
    if (!open || typeof window === 'undefined') return
    const viewport = window.visualViewport
    const update = () => setKeyboardOpen(!!viewport && window.innerHeight - viewport.height > 130)
    update()
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => { viewport?.removeEventListener('resize', update); viewport?.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [open])

  const duplicate = useMemo(() => data.habits.find((h) => !h.archivedAt && h.id !== habit?.id && h.name.trim().toLocaleLowerCase() === draft.name.trim().toLocaleLowerCase()), [data.habits, draft.name, habit?.id])
  const updateDraft = (update: (d: Draft) => Draft) => { setDraft(update); setError('') }
  const save = async () => {
    const name = draft.name.trim()
    if (!name) { setError('Give your habit a name before saving.'); setStep(1); setEditOverview(false); return }
    if (draft.type === 'checklist' && !draft.items.some((item) => item.name.trim())) {
      setError('Add at least one checklist item.'); setStep(2); setEditOverview(false); return
    }
    if (draft.scheduleMode === 'custom' && draft.days.length === 0) {
      setError('Choose at least one day.'); setStep(3); setEditOverview(false); return
    }
    const next = buildHabit(draft, habit, today, data.habits.filter((h) => !h.archivedAt).length)
    const selectedSeason = draft.seasonId ? data.seasons.find((season) => season.id === draft.seasonId) : undefined
    // A temporary habit for a future Season should not become eligible before that Season starts.
    if (!habit && draft.archiveAtSeasonEnd && selectedSeason && selectedSeason.startsAt > today) next.createdAt = selectedSeason.startsAt
    try {
      await store.saveHabitWithSeason(next)
      toast({ message: habit ? 'Changes saved' : 'Habit added' })
      onClose()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Couldn’t save this habit. Try again.')
    }
  }
  const nextStep = () => {
    if (step === 1 && !draft.name.trim()) { setError('Give your habit a name to continue.'); return }
    if (step === 2 && draft.type === 'checklist' && !draft.items.some((item) => item.name.trim())) { setError('Add at least one checklist item.'); return }
    if (step === 3 && draft.scheduleMode === 'custom' && draft.days.length === 0) { setError('Choose at least one day.'); return }
    setError('')
    setStep((s) => Math.min(5, s + 1))
  }
  const backStep = () => { setError(''); if (habit) setEditOverview(true); else setStep((s) => Math.max(1, s - 1)) }
  const preview = (!keyboardOpen || step !== 1) && (
    <div className="border-b border-[var(--line)] px-5 pb-3 pt-1">
      <div className="mb-3 h-[3px] overflow-hidden rounded-full bg-tint"><div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(step / 5) * 100}%` }} /></div>
      <div className="flex min-h-[58px] items-center gap-3 rounded-card bg-surface px-3 py-2 shadow-[0_2px_12px_rgb(15_27_51/0.04)]">
        <span className="grid size-10 shrink-0 place-items-center rounded-[14px]" style={{ background: `hsl(${draft.hue} 80% 55% / 0.14)`, color: `hsl(${draft.hue} 60% var(--lightness))` }}><Icon name={draft.icon} size={21} /></span>
        <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold">{draft.name.trim() || 'Your new habit'}</p><p className="truncate text-xs text-muted">{previewDescription(draft)}</p></div>
        <span className="grid size-8 place-items-center rounded-full bg-tint text-muted"><Icon name={draft.type === 'done' ? 'check' : draft.type === 'count' ? 'plus' : draft.type === 'timer' ? 'timer' : 'list'} size={16} /></span>
      </div>
    </div>
  )

  const footer = habit ? (
    editOverview ? <button type="button" onClick={save} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Save changes</button> : (
      <div className="flex gap-2"><button type="button" onClick={backStep} className="h-14 flex-1 rounded-control bg-tint font-semibold">Back to summary</button><button type="button" onClick={save} className="h-14 flex-1 rounded-control bg-ink font-semibold text-on-ink">Save changes</button></div>
    )
  ) : step === 1 ? (
    <div className="flex items-center gap-4"><button type="button" onClick={save} className="h-14 flex-1 rounded-control bg-ink font-semibold text-on-ink">Save habit</button><button type="button" onClick={nextStep} className="shrink-0 px-3 py-3 text-sm font-semibold text-accent">Customize <Icon name="chevronRight" size={15} /></button></div>
  ) : (
    <div className="flex gap-2"><button type="button" onClick={() => setStep((s) => Math.max(1, s - 1))} className="h-14 w-24 rounded-control bg-tint font-semibold">Back</button><button type="button" onClick={step === 5 ? save : nextStep} className="h-14 flex-1 rounded-control bg-ink font-semibold text-on-ink">{step === 5 ? 'Add habit' : 'Continue'}</button></div>
  )

  return (
    <Sheet open={open} onClose={onClose} title={habit ? 'Edit habit' : 'New habit'} footer={<div className="space-y-2">{error && <p role="alert" className="px-1 text-sm text-danger">{error}</p>}{footer}</div>} pinned={preview}>
      <div className="px-5 pb-8 pt-5">
        {habit && editOverview ? (
          <div className="space-y-3">
            <p className="mb-5 text-sm leading-6 text-muted">Jump straight to the part you want to change. Your current settings stay in place until you save.</p>
            {STEP_LABELS.map((label, index) => <button key={label} type="button" onClick={() => { setStep(index + 1); setEditOverview(false); setError('') }}
              className="flex min-h-[76px] w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tint text-sm font-semibold text-accent">{index + 1}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span><span className="mt-1 block truncate text-sm text-muted">{summaryForStep(draft, index + 1)}</span></span>
              <Icon name="chevronRight" size={18} />
            </button>)}
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false} custom={reduced}>
            <m.div key={step} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: -24 }} transition={spring.snappy}>
              <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-accent">Step {step} of 5</p>
              <h3 className="serif mb-2 text-[30px] leading-9">{STEP_LABELS[step - 1]}</h3>
              <p className="mb-6 text-sm leading-6 text-muted">{stepDescription(step)}</p>
              {step === 1 && <NameStep draft={draft} updateDraft={updateDraft} duplicate={duplicate} onViewHabits={() => { onClose(); onViewHabits() }} />}
              {step === 2 && <TypeStep draft={draft} updateDraft={updateDraft} today={today} />}
              {step === 3 && <ScheduleStep draft={draft} updateDraft={updateDraft} />}
              {step === 4 && <WhenStep draft={draft} updateDraft={updateDraft} />}
              {step === 5 && <MakeItYoursStep draft={draft} updateDraft={updateDraft} seasons={data.seasons.filter((season) => season.endsAt >= today || season.id === draft.seasonId)} habit={habit} today={today} moreOpen={moreOpen} setMoreOpen={setMoreOpen} />}
            </m.div>
          </AnimatePresence>
        )}
      </div>
    </Sheet>
  )
}

function stepDescription(step: number) {
  return ['Give it a name that makes the action feel clear.', 'Choose the way you want to measure progress.', 'Set the rhythm you want to keep.', 'Give it a place in your day, with an optional reminder.', 'Choose an icon and a color that make it feel like yours.'][step - 1]
}

function previewDescription(draft: Draft) {
  const type = draft.type === 'done' ? 'Daily check' : draft.type === 'count' ? `${draft.goal || 1} to reach` : draft.type === 'timer' ? `${draft.minutes || 1} minute ${draft.timerMode}` : `${draft.items.length} checklist items`
  const rhythm = draft.scheduleMode === 'weekly' ? `${draft.weeklyTarget} times a week` : draft.scheduleMode === 'derived' ? 'Item schedules' : draft.scheduleMode === 'weekdays' ? 'Weekdays' : draft.scheduleMode === 'custom' ? 'Custom days' : 'Every day'
  return `${type} · ${rhythm}`
}

function summaryForStep(draft: Draft, step: number) {
  if (step === 1) return draft.name.trim() || 'Name your habit'
  if (step === 2) return previewDescription({ ...draft, scheduleMode: 'every' }).split(' · ')[0]
  if (step === 3) return draft.scheduleMode === 'weekly' ? `${draft.weeklyTarget} times a week` : draft.scheduleMode === 'derived' ? 'Use item schedules' : draft.scheduleMode === 'custom' ? WEEK_ORDER.filter((d) => draft.days.includes(d)).map((d) => DAY_NAMES[d].slice(0, 3)).join(', ') || 'Choose days' : draft.scheduleMode === 'weekdays' ? 'Weekdays' : 'Every day'
  if (step === 4) return `${draft.timeOfDay[0].toUpperCase()}${draft.timeOfDay.slice(1)}${draft.reminderEnabled ? ` · ${draft.reminderHour}:${String(draft.reminderMinute).padStart(2, '0')} ${draft.reminderMeridiem}` : ''}`
  return `${draft.icon} · ${draft.allowedMisses} allowed misses${draft.seasonId ? ' · Season' : ''}`
}

function NameStep({ draft, updateDraft, duplicate, onViewHabits }: { draft: Draft; updateDraft: (u: (d: Draft) => Draft) => void; duplicate?: Habit; onViewHabits: () => void }) {
  return <>
    <input autoFocus value={draft.name} onChange={(e) => updateDraft((d) => ({ ...d, name: e.target.value.slice(0, 60), icon: d.icon === 'sparkles' ? suggestedIcon(e.target.value) : d.icon }))}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur() }} maxLength={60} placeholder="e.g. Read 10 pages"
      aria-label="Habit name" className="h-[68px] w-full rounded-card bg-surface px-4 text-[20px] font-medium outline-none placeholder:text-muted/60 focus-visible:ring-2 focus-visible:ring-accent" />
    {draft.name.length >= 50 && <p className={`mt-2 text-right text-xs tabular-nums ${draft.name.length >= 58 ? 'text-accent' : 'text-muted'}`}>{draft.name.length}/60</p>}
    {duplicate && <div className="mt-3 flex items-center justify-between gap-3 rounded-card bg-tint p-3 text-sm"><span className="text-muted">You already have a habit called “{duplicate.name}”.</span><button type="button" onClick={onViewHabits} className="shrink-0 font-semibold text-accent">View</button></div>}
    <div className="mt-6"><FieldLabel>Some ideas</FieldLabel><div className="flex flex-wrap gap-2">{SUGGESTIONS.map((name) => <button key={name} type="button" onClick={() => updateDraft((d) => ({ ...d, name, icon: suggestedIcon(name) }))}
      className="min-h-12 rounded-full bg-tint px-3.5 py-3 text-sm text-muted">{name}</button>)}</div></div>
  </>
}

function TypeStep({ draft, updateDraft, today }: { draft: Draft; updateDraft: (u: (d: Draft) => Draft) => void; today: string }) {
  return <>
    <div className="grid grid-cols-2 gap-3">{TYPE_OPTIONS.map((option) => <button key={option.type} type="button" aria-pressed={draft.type === option.type} onClick={() => updateDraft((d) => ({ ...d, type: option.type, scheduleMode: option.type === 'checklist' && d.scheduleMode === 'every' ? 'derived' : option.type !== 'checklist' && d.scheduleMode === 'derived' ? 'every' : d.scheduleMode, icon: option.type === 'timer' && d.icon === 'sparkles' ? 'timer' : option.type === 'checklist' && d.icon === 'sparkles' ? 'list' : d.icon }))}
      className={`min-h-[118px] rounded-card p-4 text-left transition-colors ${draft.type === option.type ? 'bg-[color-mix(in_srgb,var(--accent)_12%,var(--surface))] ring-2 ring-accent' : 'bg-surface'}`}>
      <span className="mb-3 grid size-9 place-items-center rounded-[12px] bg-tint text-accent"><Icon name={option.icon} /></span><span className="block font-semibold">{option.title}</span><span className="mt-1 block text-xs text-muted">{option.desc}</span>
    </button>)}</div>
    {draft.type === 'count' && <div className="mt-5 rounded-card bg-tint p-4"><FieldLabel>What is your target each day?</FieldLabel><div className="flex items-center gap-3"><input type="number" min={1} max={999} value={draft.goal} onChange={(e) => updateDraft((d) => ({ ...d, goal: Math.max(1, Math.min(999, Number(e.target.value) || 1)) }))} className="h-14 w-28 rounded-control bg-surface px-4 text-xl font-semibold outline-none" /><span className="text-sm text-muted">times / units</span></div></div>}
    {draft.type === 'timer' && <div className="mt-5 space-y-4 rounded-card bg-tint p-4"><div><FieldLabel>How long is your target?</FieldLabel><div className="flex items-center gap-3"><input type="number" min={1} max={1440} value={draft.minutes} onChange={(e) => updateDraft((d) => ({ ...d, minutes: Math.max(1, Math.min(1440, Number(e.target.value) || 1)) }))} className="h-14 w-28 rounded-control bg-surface px-4 text-xl font-semibold outline-none" /><span className="text-sm text-muted">minutes</span></div></div><div><FieldLabel>Timer style</FieldLabel><div className="grid grid-cols-2 gap-2">{(['countdown', 'stopwatch'] as const).map((mode) => <button key={mode} type="button" aria-pressed={draft.timerMode === mode} onClick={() => updateDraft((d) => ({ ...d, timerMode: mode }))} className={`h-12 rounded-control text-sm font-semibold ${draft.timerMode === mode ? 'bg-ink text-on-ink' : 'bg-surface text-muted'}`}>{mode === 'countdown' ? 'Countdown' : 'Stopwatch'}</button>)}</div><p className="mt-2 text-xs leading-5 text-muted">Both count toward your target. Stopwatch counts up; countdown shows the time remaining.</p></div></div>}
    {draft.type === 'checklist' && <ChecklistEditor draft={draft} setDraft={updateDraft} today={today} />}
  </>
}

function ScheduleStep({ draft, updateDraft }: { draft: Draft; updateDraft: (u: (d: Draft) => Draft) => void }) {
  const options: { value: ScheduleMode; title: string; desc: string }[] = [
    ...(draft.type === 'checklist' ? [{ value: 'derived' as const, title: 'Use item schedules', desc: 'Each item decides when it appears' }] : []),
    { value: 'every', title: 'Every day', desc: 'Build a daily rhythm' },
    { value: 'weekdays', title: 'Weekdays', desc: 'Monday to Friday' },
    { value: 'custom', title: 'Custom days', desc: 'Choose the days' },
    { value: 'weekly', title: 'Weekly target', desc: 'A number of times each week' },
  ]
  return <>
    <div className="space-y-2">{options.map((o) => <button key={o.value} type="button" aria-pressed={draft.scheduleMode === o.value} onClick={() => updateDraft((d) => ({ ...d, scheduleMode: o.value, days: o.value === 'weekdays' ? [1, 2, 3, 4, 5] : o.value === 'every' || o.value === 'weekly' || o.value === 'derived' ? [0, 1, 2, 3, 4, 5, 6] : d.days }))}
      className={`flex min-h-[68px] w-full items-center gap-3 rounded-card px-4 py-3 text-left ${draft.scheduleMode === o.value ? 'bg-[color-mix(in_srgb,var(--accent)_12%,var(--surface))] ring-2 ring-accent' : 'bg-surface'}`}>
      <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${draft.scheduleMode === o.value ? 'border-accent bg-accent text-white' : 'border-muted/40'}`}>{draft.scheduleMode === o.value && <Icon name="check" size={13} />}</span>
      <span className="flex-1"><span className="block font-semibold">{o.title}</span><span className="text-xs text-muted">{o.desc}</span></span>
    </button>)}</div>
    {draft.scheduleMode === 'custom' && <div className="mt-5 rounded-card bg-tint p-4"><FieldLabel>Choose your days</FieldLabel><div className="grid grid-cols-4 gap-2">{WEEK_ORDER.map((day, i) => <button key={day} type="button" aria-pressed={draft.days.includes(day)} onClick={() => updateDraft((v) => ({ ...v, days: v.days.includes(day) ? v.days.filter((x) => x !== day) : [...v.days, day] }))}
      className={`grid size-12 place-items-center rounded-full text-sm font-semibold ${draft.days.includes(day) ? 'bg-ink text-on-ink' : 'bg-surface text-muted'}`}>{DAY_LABELS[i]}</button>)}</div><p className="mt-3 text-xs text-muted">{draft.days.length ? WEEK_ORDER.filter((d) => draft.days.includes(d)).map((d) => DAY_NAMES[d].slice(0, 3)).join(' · ') : 'Choose at least one day.'}</p></div>}
    {draft.scheduleMode === 'weekly' && <div className="mt-5 rounded-card bg-tint p-4"><FieldLabel>How many times a week?</FieldLabel><div className="grid grid-cols-4 gap-2">{[1, 2, 3, 4, 5, 6, 7].map((n) => <button key={n} type="button" aria-pressed={draft.weeklyTarget === n} onClick={() => updateDraft((d) => ({ ...d, weeklyTarget: n }))} className={`grid size-12 place-items-center rounded-full text-sm font-semibold ${draft.weeklyTarget === n ? 'bg-ink text-on-ink' : 'bg-surface text-muted'}`}>{n}</button>)}</div><p className="mt-3 text-xs text-muted">You can complete this on any days. The weekly goal is what matters.</p></div>}
    {draft.type === 'checklist' && <>
      <p className="mt-4 rounded-card bg-tint p-4 text-xs leading-5 text-muted">For checklist habits, each item’s weekday schedule also determines which days have something to complete.</p>
      {draft.scheduleMode !== 'derived' && draft.scheduleMode !== 'weekly' && (() => {
        const selected = draft.scheduleMode === 'every' ? [0, 1, 2, 3, 4, 5, 6] : draft.scheduleMode === 'weekdays' ? [1, 2, 3, 4, 5] : draft.days
        const empty = selected.filter((day) => !draft.items.some((item) => item.days === 'all' || item.days.includes(day)))
        return empty.length ? <p role="status" className="mt-3 rounded-card bg-[color-mix(in_srgb,var(--gold)_12%,var(--surface))] p-4 text-xs leading-5">Nothing on {empty.map((day) => DAY_NAMES[day]).join(', ')}. Add an item for {empty.length === 1 ? 'this day' : 'these days'}, or choose “Use item schedules”.</p> : null
      })()}
    </>}
  </>
}

function WhenStep({ draft, updateDraft }: { draft: Draft; updateDraft: (u: (d: Draft) => Draft) => void }) {
  return <>
    <FieldLabel>What part of your day?</FieldLabel>
    <div className="grid grid-cols-2 gap-2">{TIMES.map((t) => <button key={t.value} type="button" aria-pressed={draft.timeOfDay === t.value} onClick={() => updateDraft((d) => ({ ...d, timeOfDay: t.value }))}
      className={`min-h-[76px] rounded-card px-3 py-3 text-left ${draft.timeOfDay === t.value ? 'bg-[color-mix(in_srgb,var(--accent)_12%,var(--surface))] ring-2 ring-accent' : 'bg-surface'}`}><span className="block font-semibold">{t.title}</span><span className="text-xs text-muted">{t.subtitle}</span></button>)}</div>
    <div className="mt-6 rounded-card bg-tint p-4">
      <div className="flex items-center justify-between gap-3"><div><p className="font-semibold">Reminder</p><p className="text-xs text-muted">A nudge at a time you choose</p></div><ToggleSwitch label="Enable reminder" checked={draft.reminderEnabled} onChange={() => updateDraft((d) => ({ ...d, reminderEnabled: !d.reminderEnabled }))} /></div>
      {draft.reminderEnabled && <div className="mt-5"><p className="mb-3 text-sm font-medium">Choose a time</p><div className="flex gap-2"><WheelColumn label="Hour" values={Array.from({ length: 12 }, (_, i) => i + 1)} value={draft.reminderHour} onChange={(v) => updateDraft((d) => ({ ...d, reminderHour: v }))} /><WheelColumn label="Minute" values={Array.from({ length: 12 }, (_, i) => i * 5)} value={draft.reminderMinute} onChange={(v) => updateDraft((d) => ({ ...d, reminderMinute: v }))} format={(v) => String(v).padStart(2, '0')} /><WheelColumn label="Period" values={['AM', 'PM']} value={draft.reminderMeridiem} onChange={(v) => updateDraft((d) => ({ ...d, reminderMeridiem: v as 'AM' | 'PM' }))} /></div><p className="mt-2 text-center text-xs text-muted">Scroll each column or tap a value.</p></div>}
    </div>
  </>
}

/** A fully app-rendered switch. The thumb is explicitly anchored to the track so
 * Android's absolute-position static-position rules cannot push it outside. */
function ToggleSwitch({ checked, label, onChange }: { checked: boolean; label: string; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange}
      className="inline-flex h-12 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <span aria-hidden="true" className={`relative block h-7 w-12 rounded-full transition-colors duration-200 ${checked ? 'bg-accent' : 'bg-[color-mix(in_srgb,var(--ink)_22%,transparent)]'}`}>
        <span className={`absolute left-1 top-1 size-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.22)] transition-transform duration-200 ease-out ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
      </span>
    </button>
  )
}

/** Custom season picker; deliberately avoids the platform-native browser picker. */
function SeasonPicker({ seasons, value, onChange }: { seasons: Season[]; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const listboxId = useId()
  const options = [{ id: '', name: 'No season' }, ...seasons.map((season) => ({ id: season.id, name: season.name }))]
  const selectedIndex = Math.max(0, options.findIndex((option) => option.id === value))
  const selected = options[selectedIndex]

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (open) optionRefs.current[selectedIndex]?.focus()
  }, [open, selectedIndex])

  const moveFocus = (current: number, delta: number) => {
    const next = (current + delta + options.length) % options.length
    optionRefs.current[next]?.focus()
  }

  return (
    <div ref={rootRef} className="min-w-0">
      <button ref={triggerRef} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={listboxId}
        onClick={() => setOpen((isOpen) => !isOpen)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className="flex h-14 w-full items-center justify-between gap-3 rounded-control border border-[color-mix(in_srgb,var(--accent)_72%,transparent)] bg-surface px-4 text-left shadow-[inset_0_1px_0_rgb(255_255_255/0.025)] transition-colors hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        <span className="min-w-0 truncate text-[15px] font-medium">{selected.name}</span>
        <m.span aria-hidden="true" animate={{ rotate: open ? 180 : 0 }} transition={spring.snappy} className="grid size-6 shrink-0 place-items-center text-muted">
          <Icon name="chevronDown" size={18} />
        </m.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div id={listboxId} role="listbox" aria-label="Season" initial={{ opacity: 0, height: 0, y: -4 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }} exit={{ opacity: 0, height: 0, y: -4 }} transition={spring.snappy}
            className="mt-2 max-h-56 overflow-y-auto rounded-card border border-[var(--line)] bg-surface p-1.5 shadow-[0_12px_28px_rgb(0_0_0/0.18)]">
            {options.map((option, index) => {
              const isSelected = option.id === value
              return (
                <button key={option.id || 'no-season'} ref={(node) => { optionRefs.current[index] = node }} type="button" role="option"
                  aria-selected={isSelected} data-season-option="true" onClick={() => { onChange(option.id); setOpen(false); triggerRef.current?.focus() }}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowDown') { event.preventDefault(); moveFocus(index, 1) }
                    else if (event.key === 'ArrowUp') { event.preventDefault(); moveFocus(index, -1) }
                    else if (event.key === 'Home') { event.preventDefault(); optionRefs.current[0]?.focus() }
                    else if (event.key === 'End') { event.preventDefault(); optionRefs.current[options.length - 1]?.focus() }
                    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); triggerRef.current?.focus() }
                  }}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-control px-3 text-left text-sm transition-colors ${isSelected ? 'bg-[color-mix(in_srgb,var(--accent)_13%,var(--surface))] font-semibold text-ink' : 'text-muted hover:bg-tint hover:text-ink'}`}>
                  <span className="min-w-0 truncate">{option.name}</span>
                  <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${isSelected ? 'border-accent bg-accent text-white' : 'border-[color-mix(in_srgb,var(--muted)_55%,transparent)]'}`}>
                    {isSelected && <Icon name="check" size={13} />}
                  </span>
                </button>
              )
            })}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function MakeItYoursStep({ draft, updateDraft, seasons, habit, today, moreOpen, setMoreOpen }: {
  draft: Draft; updateDraft: (u: (d: Draft) => Draft) => void; seasons: Season[]; habit: Habit | null; today: DateKey; moreOpen: boolean; setMoreOpen: (open: boolean) => void
}) {
  return <>
    <FieldLabel>Choose an icon</FieldLabel>
    <div className="grid grid-cols-5 gap-2 min-[420px]:grid-cols-6">{HABIT_ICON_NAMES.map((name) => <button key={name} type="button" aria-label={`${name} icon`} aria-pressed={draft.icon === name} title={name}
      onClick={() => updateDraft((d) => ({ ...d, icon: name }))} className={`grid aspect-square place-items-center rounded-[14px] ${draft.icon === name ? 'bg-[color-mix(in_srgb,var(--accent)_14%,var(--surface))] text-accent ring-2 ring-accent' : 'bg-surface text-ink'}`}><Icon name={name} size={22} /></button>)}</div>
    <div className="mt-6"><FieldLabel>Choose a color</FieldLabel><div className="flex flex-wrap gap-3">{HUES.map((hue) => <button key={hue} type="button" aria-label={`Color ${hue}`} aria-pressed={draft.hue === hue} onClick={() => updateDraft((d) => ({ ...d, hue }))}
      className={`grid size-12 place-items-center rounded-full ${draft.hue === hue ? 'ring-2 ring-ink ring-offset-2 ring-offset-bg' : ''}`} style={{ background: `hsl(${hue} 67% 52%)` }}>{draft.hue === hue && <Icon name="check" size={17} />}</button>)}</div></div>
    <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)} className="mt-7 flex min-h-14 w-full items-center justify-between border-t border-[var(--line)] pt-4 text-left"><span><span className="block font-semibold">More options</span><span className="text-xs text-muted">Season, intention and flexibility</span></span><m.span animate={{ rotate: moreOpen ? 180 : 0 }} transition={spring.snappy}><Icon name="chevronDown" /></m.span></button>
    <AnimatePresence initial={false}>{moreOpen && <m.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={spring.soft} className="overflow-hidden">
      <div className="space-y-5 pb-2 pt-3">
        <div><FieldLabel>Season</FieldLabel>{habit?.seasonId ? <div className="rounded-card bg-surface p-3"><p className="text-sm font-semibold">{seasons.find((season) => season.id === habit.seasonId)?.name ?? 'Current Season'}</p><p className="mt-1 text-xs leading-5 text-muted">Season membership is managed separately. To remove this habit, use “Remove from this Season” in its detail screen so the history stays consistent.</p></div> : <SeasonPicker seasons={seasons} value={draft.seasonId} onChange={(seasonId) => updateDraft((d) => ({ ...d, seasonId, archiveAtSeasonEnd: seasonId ? d.archiveAtSeasonEnd : false }))} />}</div>
        {draft.seasonId && seasons.some((season) => season.id === draft.seasonId && season.endsAt >= today) && <div className="flex items-center justify-between gap-3 rounded-card bg-tint p-4"><div className="min-w-0"><p className="text-sm font-semibold">At Season end</p><p className="text-xs text-muted">{draft.archiveAtSeasonEnd ? 'Archive this habit automatically' : 'Keep this habit active afterwards'}</p></div><ToggleSwitch label="Archive at Season end" checked={draft.archiveAtSeasonEnd} onChange={() => updateDraft((d) => ({ ...d, archiveAtSeasonEnd: !d.archiveAtSeasonEnd }))} /></div>}
        {draft.seasonId && seasons.some((season) => season.id === draft.seasonId && season.endsAt < today) && <p className="rounded-card bg-tint p-3 text-xs leading-5 text-muted">This is a past Season link kept for history. The habit will continue as an ordinary habit.</p>}
        <div><FieldLabel>Allowed misses</FieldLabel><div className="grid grid-cols-3 gap-2">{([0, 1, 2] as const).map((n) => <button key={n} type="button" aria-pressed={draft.allowedMisses === n} onClick={() => updateDraft((d) => ({ ...d, allowedMisses: n }))} className={`h-12 rounded-control text-sm font-semibold ${draft.allowedMisses === n ? 'bg-ink text-on-ink' : 'bg-surface text-muted'}`}>{n === 0 ? 'None' : `${n} a month`}</button>)}</div></div>
        <div><FieldLabel>Intention <span className="font-normal text-muted">(optional)</span></FieldLabel><textarea value={draft.intention} maxLength={140} onChange={(e) => updateDraft((d) => ({ ...d, intention: e.target.value }))} placeholder="Why does this matter to you?" rows={2} className="w-full resize-none rounded-control bg-surface p-3 text-sm outline-none placeholder:text-muted" /></div>
        <div><FieldLabel>After I… <span className="font-normal text-muted">(optional cue)</span></FieldLabel><input value={draft.cue} maxLength={100} onChange={(e) => updateDraft((d) => ({ ...d, cue: e.target.value }))} placeholder="e.g. After breakfast" className="h-12 w-full rounded-control bg-surface px-3 text-sm outline-none placeholder:text-muted" /></div>
        <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold">Track streak</p><p className="text-xs text-muted">Count consecutive completions</p></div><ToggleSwitch label="Track streak" checked={draft.trackStreak} onChange={() => updateDraft((d) => ({ ...d, trackStreak: !d.trackStreak }))} /></div>
      </div>
    </m.div>}</AnimatePresence>
  </>
}
