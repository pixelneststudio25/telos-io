import { m, useReducedMotion } from 'motion/react'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { EmptyState } from '../../components/EmptyState'
import { useToast } from '../../components/Toast'
import { Icon } from '../../icons'
import { habitContext } from '../../domain/habitMetrics'
import { DAY_STATE_LABEL, filterHabits, formatSchedule, lastDays, moveHabit, type DayState, type HabitFilter } from '../../domain/habitsView'
import { habitPausedOn, isDone } from '../../domain/schedule'
import { currentStreak, weeklyStreak } from '../../domain/streak'
import type { Data, DateKey, Habit } from '../../domain/types'
import { haptic } from '../../lib/haptics'
import { useLongPress } from '../../lib/longPress'
import { spring } from '../../motion/tokens'
import type { Store } from '../../state/store'
import { RestoreChoiceSheet } from './RestoreChoiceSheet'
import { chip, HabitTile } from './ui'

export type ViewMode = 'rows' | 'cards'
export interface ListState { view: ViewMode; filter: HabitFilter; query: string; searchOpen: boolean; editOrder: boolean; archivedOpen: boolean; selecting: boolean; selectKind: 'active' | 'archived'; selected: string[] }
export const initialListState: ListState = { view: 'rows', filter: 'all', query: '', searchOpen: false, editOrder: false, archivedOpen: false, selecting: false, selectKind: 'active', selected: [] }

const FILTERS: { id: HabitFilter; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'today', label: 'Today' }, { id: 'streak', label: 'Streaking' }, { id: 'paused', label: 'Paused' }]

interface RowInfo { streakN: number; streakLabel: string; doneToday: boolean; paused: boolean; strip: { key: DateKey; state: DayState }[] }

const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** The round tick on a row in select mode. */
function SelectMark({ checked }: { checked: boolean }) {
  return <span aria-hidden="true" className={`grid size-7 place-items-center rounded-full border-2 ${checked ? 'border-accent bg-accent text-on-ink' : 'border-muted/50'}`}>
    {checked && <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
  </span>
}

/** One archived habit. In select mode it becomes a checkbox row and Restore steps aside. */
function ArchivedItem({ habit, selecting, checked, onOpen, onToggle, onStart, onRestore }: { habit: Habit; selecting: boolean; checked: boolean; onOpen: (id: string) => void; onToggle: (id: string) => void; onStart: (id: string) => void; onRestore: (h: Habit) => void }) {
  const press = useLongPress(() => onStart(habit.id))
  return <li className={`grid min-h-[64px] grid-cols-[1fr_auto] items-center gap-2 rounded-[20px] bg-surface py-2 pl-3 pr-2 ${selecting ? '' : 'opacity-60'} ${checked ? 'ring-2 ring-accent' : ''}`}>
    <button type="button" data-habit-row={habit.id} aria-label={`${habit.name}, archived`} role={selecting ? 'checkbox' : undefined} aria-checked={selecting ? checked : undefined}
      onClick={() => { if (press.consumeClick()) return; if (selecting) onToggle(habit.id); else onOpen(habit.id) }}
      {...(selecting ? { onContextMenu: press.handlers.onContextMenu } : press.handlers)}
      className={`${selecting ? 'col-span-2 grid-cols-[auto_1fr_auto]' : 'grid-cols-[auto_1fr]'} grid select-none [-webkit-touch-callout:none] items-center gap-3 text-left`}>
      <HabitTile habit={habit} size="row" />
      <span className="min-w-0"><span className="block truncate text-[16px] font-medium">{habit.name}</span><span className="block text-[13px] text-muted">Archived</span></span>
      {selecting && <SelectMark checked={checked} />}
    </button>
    {!selecting && <button type="button" onClick={() => onRestore(habit)} className="h-10 rounded-full bg-tint px-4 text-[14px] font-medium">Restore</button>}
  </li>
}

const Row = memo(function Row({ habit, info, card, selecting, checked, onOpen, onToggle, onStart }: { habit: Habit; info: RowInfo; card: boolean; selecting: boolean; checked: boolean; onOpen: (id: string) => void; onToggle: (id: string) => void; onStart: (id: string) => void }) {
  const press = useLongPress(() => onStart(habit.id))
  const schedule = formatSchedule(habit)
  const label = [habit.name, schedule, info.paused ? 'paused' : '', info.streakN ? `streak ${info.streakLabel === `${info.streakN} wk` ? `${info.streakN} weeks` : plural(info.streakN)}` : '', info.doneToday && !info.paused ? 'done today' : ''].filter(Boolean).join(', ')
  return <button type="button" data-habit-row={habit.id} aria-label={label} role={selecting ? 'checkbox' : undefined} aria-checked={selecting ? checked : undefined}
    onClick={() => { if (press.consumeClick()) return; if (selecting) onToggle(habit.id); else onOpen(habit.id) }}
    {...(selecting ? { onContextMenu: press.handlers.onContextMenu } : press.handlers)}
    className={`grid w-full select-none [-webkit-touch-callout:none] grid-cols-[auto_1fr_auto_auto] items-center gap-3 bg-surface text-left ${checked ? 'ring-2 ring-accent ' : ''}${card ? 'min-h-[92px] rounded-[24px] py-4 pl-4 pr-2.5 shadow-[0_10px_30px_-14px_rgb(15_27_51/0.18)]' : 'min-h-[68px] rounded-[20px] py-2.5 pl-3 pr-1.5'} ${info.paused ? 'opacity-60' : ''}`}>
    <HabitTile habit={habit} size={card ? 'card' : 'row'} />
    <span className="min-w-0">
      <span className="block break-words line-clamp-2 text-[16px] font-medium leading-6">{habit.name}</span>
      <span className="block truncate text-[13px] leading-5 text-muted">{schedule}{info.paused ? ' · Paused' : info.doneToday ? <> · <span className="font-medium text-accent-text">Done today</span></> : ''}</span>
      {card && <span className="mt-2 flex gap-1" aria-hidden="true">{info.strip.map((c) => <i key={c.key} title={`${c.key}: ${DAY_STATE_LABEL[c.state]}`} className={`size-3.5 rounded-[4px] hs-${c.state}`} />)}</span>}
    </span>
    {info.streakN > 0 && !info.paused ? <span aria-label={`Current streak ${info.streakLabel === `${info.streakN} wk` ? `${info.streakN} weeks` : plural(info.streakN)}`} className="flex items-center gap-1 text-[14px] font-semibold tabular-nums text-gold"><Icon name="flame" size={16} />{info.streakLabel}</span> : <span />}
    {selecting ? <SelectMark checked={checked} /> : <span className="text-muted"><Icon name="chevronRight" size={18} /></span>}
  </button>
})

export function HabitList({ data, store, today, list, setList, onOpen, onCreate }: { data: Data; store: Store; today: DateKey; list: ListState; setList: (patch: Partial<ListState>) => void; onOpen: (id: string) => void; onCreate: () => void }) {
  const toast = useToast()
  const reduced = useReducedMotion()
  const [restoreChoice, setRestoreChoice] = useState<Habit | null>(null)
  const [announce, setAnnounce] = useState('')
  const ctx = useMemo(() => habitContext(data), [data])
  const weekStart = data.settings.weekStart

  const infoFor = useMemo(() => {
    const map = new Map<string, RowInfo>()
    for (const h of data.habits) {
      if (h.archivedAt) continue
      const weekly = !!h.weeklyTarget
      const n = !h.trackStreak ? 0 : weekly ? weeklyStreak(h, ctx, today, weekStart) : currentStreak(h, ctx, today, weekStart)
      map.set(h.id, { streakN: n, streakLabel: weekly ? `${n} wk` : `${n}`, paused: habitPausedOn(h, today), doneToday: isDone(h, ctx.log(h.id, today), today), strip: list.view === 'cards' ? lastDays(h, ctx, today, 7) : [] })
    }
    return map
  }, [data.habits, ctx, today, weekStart, list.view])

  const everyActive = useMemo(() => data.habits.filter((h) => !h.archivedAt).sort((a, b) => a.order - b.order), [data.habits])
  const visible = useMemo(() => filterHabits(everyActive, { query: list.query, filter: list.filter, today, streakOf: (h) => infoFor.get(h.id)?.streakN ?? 0, editOrder: list.editOrder }), [everyActive, list.query, list.filter, list.editOrder, today, infoFor])
  const archived = useMemo(() => data.habits.filter((h) => !!h.archivedAt).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '') || a.order - b.order), [data.habits])

  // Select mode. Only what is on screen can be selected, so actions never touch habits you cannot see.
  const toggle = useCallback((id: string) => {
    const selected = list.selected.includes(id) ? list.selected.filter((x) => x !== id) : [...list.selected, id]
    setList({ selected })
    setAnnounce(`${selected.length} selected`)
  }, [list.selected, setList])
  const start = useCallback((id: string, kind: 'active' | 'archived' = 'active') => {
    haptic(data.settings.haptics)
    setList({ selecting: true, selectKind: kind, selected: [id], editOrder: false, searchOpen: false, ...(kind === 'archived' ? { archivedOpen: true } : {}) })
    setAnnounce('Select mode on. 1 selected')
  }, [data.settings.haptics, setList])
  const beginArchivedSelect = () => {
    setList({ selecting: true, selectKind: 'archived', selected: [], editOrder: false, searchOpen: false, archivedOpen: true })
    setAnnounce('Select mode on. None selected')
  }
  const startArchived = useCallback((id: string) => start(id, 'archived'), [start])
  const activeSelecting = list.selecting && list.selectKind === 'active'
  const archivedSelecting = list.selecting && list.selectKind === 'archived'
  const selectable = archivedSelecting ? archived : visible
  const visibleIds = selectable.map((h) => h.id)
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => list.selected.includes(id))
  const selectAll = () => { setList({ selected: visibleIds }); setAnnounce(`${visibleIds.length} selected`) }
  const selectNone = () => { setList({ selected: [] }); setAnnounce('None selected') }
  const visibleKey = visibleIds.join('|')
  useEffect(() => {
    if (!list.selecting) return
    const here = new Set(visibleKey ? visibleKey.split('|') : [])
    const kept = list.selected.filter((id) => here.has(id))
    if (kept.length !== list.selected.length) setList({ selected: kept })
  }, [list.selecting, list.selected, visibleKey, setList])

  const move = (id: string, dir: -1 | 1) => {
    const ids = everyActive.map((h) => h.id)
    const next = moveHabit(ids, id, dir)
    if (next === ids) return
    void store.reorderHabits(next).then(() => setAnnounce(`${data.habits.find((h) => h.id === id)?.name ?? 'Habit'} moved ${dir < 0 ? 'up' : 'down'}`)).catch(() => toast({ message: 'Couldn’t save. Try again.' }))
  }

  const restore = (h: Habit) => {
    const season = data.seasons.find((s) => s.id === h.seasonId)
    if (h.archiveAtSeasonEnd && season && season.endsAt < today) { setRestoreChoice(h); return }
    void store.restoreHabit(h.id, today).then(() => toast({ message: 'Habit restored' })).catch(() => toast({ message: 'Couldn’t restore this habit.' }))
  }

  // Paused habits fold away in the plain list. Filtering, searching, selecting and reordering show one flat list.
  const [restingOpen, setRestingOpen] = useState<boolean | null>(null)
  const grouped = list.filter === 'all' && !list.query && !list.editOrder && !list.selecting
  const resting = grouped ? visible.filter((h) => infoFor.get(h.id)?.paused) : []
  const main = grouped ? visible.filter((h) => !infoFor.get(h.id)?.paused) : visible
  const showResting = restingOpen ?? main.length === 0
  const gap = list.view === 'cards' && !list.editOrder ? 'space-y-3' : 'space-y-2'
  const renderRow = (h: Habit, i: number) => <m.li key={h.id} layout={reduced ? false : 'position'} transition={spring.soft}>
        {list.editOrder
          ? <div className="grid min-h-[68px] grid-cols-[auto_1fr_auto_auto] items-center gap-2 rounded-[20px] bg-surface py-2.5 pl-3 pr-2">
            <HabitTile habit={h} size="row" />
            <span className="line-clamp-2 min-w-0 break-words pl-1 text-[16px] font-medium">{h.name}</span>
            <button type="button" aria-label={`Move ${h.name} up`} disabled={i === 0} onClick={() => move(h.id, -1)} className={chip}><Icon name="chevronUp" size={20} /></button>
            <button type="button" aria-label={`Move ${h.name} down`} disabled={i === visible.length - 1} onClick={() => move(h.id, 1)} className={chip}><Icon name="chevronDown" size={20} /></button>
          </div>
          : <Row habit={h} info={infoFor.get(h.id)!} card={list.view === 'cards'} selecting={activeSelecting} checked={list.selected.includes(h.id)} onOpen={onOpen} onToggle={toggle} onStart={start} />}
      </m.li>

  if (!everyActive.length && !archived.length) return <EmptyState title="Make space for what matters" body="Create your first habit. You can edit its rhythm, track progress and keep its history here." action="Create your first habit" onAction={onCreate} />

  return <>
    {list.searchOpen && !list.editOrder && !list.selecting && <div className="mb-3 flex h-12 items-center gap-2 rounded-full border border-[var(--line)] bg-surface pl-4 pr-1 shadow-[0_8px_24px_-14px_rgb(15_27_51/0.35)] transition-colors focus-within:border-[var(--accent)]">
      <span aria-hidden="true" className="text-muted"><Icon name="search" size={18} /></span>
      <input autoFocus type="search" value={list.query} onChange={(e) => setList({ query: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setList({ searchOpen: false, query: '' }) }}
        aria-label="Search habits" placeholder="Search habits" enterKeyHint="search" className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:appearance-none" />
      <button type="button" aria-label="Close search" onClick={() => setList({ searchOpen: false, query: '' })} className="grid size-10 shrink-0 place-items-center rounded-full text-muted active:bg-tint"><Icon name="close" size={16} /></button>
    </div>}
    {!list.editOrder && !list.selecting && <div role="group" aria-label="Filter habits" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
      {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={list.filter === f.id} onClick={() => setList({ filter: f.id })}
        className={`h-10 shrink-0 rounded-[20px] px-4 text-[14px] font-medium ${list.filter === f.id ? 'bg-ink text-on-ink' : 'bg-tint text-muted'}`}>{f.label}</button>)}
    </div>}
    <div role="status" className="sr-only">{announce}</div>
    {list.selecting && <div className="mt-3 flex items-center justify-between gap-3">
      <p className="min-w-0 truncate text-[13px] text-muted">{!archivedSelecting && (list.filter !== 'all' || list.query) ? `Showing ${list.query ? `“${list.query}”` : FILTERS.find((f) => f.id === list.filter)?.label}. ` : ''}{archivedSelecting ? 'Tap archived habits to select them.' : 'Tap habits to select them.'}</p>
      <button type="button" onClick={allSelected ? selectNone : selectAll} className="h-10 shrink-0 rounded-full bg-tint px-4 text-[14px] font-medium">{allSelected ? 'Clear' : 'Select all'}</button>
    </div>}
    {list.editOrder && <p className="mt-3 text-[13px] text-muted">Edit order is on. Use the arrows to move habits, then tap Done.</p>}

    {archivedSelecting ? null : visible.length === 0 ? <p className="py-10 text-center text-[15px] text-muted">No habits match.</p> : <>
      {main.length > 0 && <ul className={`mt-4 ${gap}`}>{main.map(renderRow)}</ul>}
      {resting.length > 0 && <div className="mt-4">
        <button type="button" aria-expanded={showResting} onClick={() => setRestingOpen(!showResting)} className="flex h-11 items-center gap-1.5 rounded-full bg-tint px-4 text-[14px] font-medium">
          Paused · {resting.length} <Icon name={showResting ? 'chevronUp' : 'chevronDown'} size={16} />
        </button>
        {showResting && <ul className={`mt-3 ${gap}`}>{resting.map(renderRow)}</ul>}
      </div>}
    </>}

    {archived.length > 0 && !list.editOrder && (!list.selecting || archivedSelecting) && <div className={archivedSelecting ? 'mt-4' : 'mt-5'}>
      {!archivedSelecting && <div className="flex items-center justify-between gap-3">
        <button type="button" aria-expanded={list.archivedOpen} onClick={() => setList({ archivedOpen: !list.archivedOpen })} className="flex h-10 items-center gap-1.5 rounded-full bg-tint px-4 text-[14px] font-medium">
          Archived habits · {archived.length} <Icon name={list.archivedOpen ? 'chevronUp' : 'chevronDown'} size={16} />
        </button>
        {list.archivedOpen && <button type="button" onClick={beginArchivedSelect} aria-label="Select archived habits" className="h-10 rounded-full px-3 text-[14px] font-medium text-muted">Select</button>}
      </div>}
      {(list.archivedOpen || archivedSelecting) && <ul className="mt-3 space-y-2">{archived.map((h) => <ArchivedItem key={h.id} habit={h} selecting={archivedSelecting} checked={list.selected.includes(h.id)} onOpen={onOpen} onToggle={toggle} onStart={startArchived} onRestore={restore} />)}</ul>}
    </div>}
    <RestoreChoiceSheet habit={restoreChoice} data={data} store={store} open={!!restoreChoice} onClose={() => setRestoreChoice(null)} onRestored={(message) => { toast({ message }); setRestoreChoice(null) }} />
  </>
}
