import { m, useReducedMotion } from 'motion/react'
import { memo, useMemo, useState } from 'react'
import { EmptyState } from '../../components/EmptyState'
import { useToast } from '../../components/Toast'
import { Icon } from '../../icons'
import { habitContext } from '../../domain/habitMetrics'
import { DAY_STATE_LABEL, filterHabits, formatSchedule, lastDays, moveHabit, type DayState, type HabitFilter } from '../../domain/habitsView'
import { habitPausedOn, isDone } from '../../domain/schedule'
import { currentStreak, weeklyStreak } from '../../domain/streak'
import type { Data, DateKey, Habit } from '../../domain/types'
import { spring } from '../../motion/tokens'
import type { Store } from '../../state/store'
import { RestoreChoiceSheet } from './RestoreChoiceSheet'
import { chip, HabitTile } from './ui'

export type ViewMode = 'rows' | 'cards'
export interface ListState { view: ViewMode; filter: HabitFilter; query: string; searchOpen: boolean; editOrder: boolean; archivedOpen: boolean }
export const initialListState: ListState = { view: 'rows', filter: 'all', query: '', searchOpen: false, editOrder: false, archivedOpen: false }

const FILTERS: { id: HabitFilter; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'today', label: 'Today' }, { id: 'streak', label: 'Streaking' }, { id: 'paused', label: 'Paused' }]

interface RowInfo { streakN: number; streakLabel: string; doneToday: boolean; paused: boolean; strip: { key: DateKey; state: DayState }[] }

const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

const Row = memo(function Row({ habit, info, card, onOpen }: { habit: Habit; info: RowInfo; card: boolean; onOpen: (id: string) => void }) {
  const schedule = formatSchedule(habit)
  const label = [habit.name, schedule, info.paused ? 'paused' : '', info.streakN ? `streak ${info.streakLabel === `${info.streakN} wk` ? `${info.streakN} weeks` : plural(info.streakN)}` : '', info.doneToday && !info.paused ? 'done today' : ''].filter(Boolean).join(', ')
  return <button type="button" data-habit-row={habit.id} aria-label={label} onClick={() => onOpen(habit.id)}
    className={`grid w-full grid-cols-[auto_1fr_auto_auto] items-center gap-3 bg-surface text-left ${card ? 'min-h-[92px] rounded-[24px] py-4 pl-4 pr-2.5 shadow-[0_10px_30px_-14px_rgb(15_27_51/0.18)]' : 'min-h-[68px] rounded-[20px] py-2.5 pl-3 pr-1.5'} ${info.paused ? 'opacity-60' : ''}`}>
    <HabitTile habit={habit} size={card ? 'card' : 'row'} />
    <span className="min-w-0">
      <span className="block truncate text-[16px] font-medium leading-6">{habit.name}</span>
      <span className="block truncate text-[13px] leading-5 text-muted">{schedule}{info.paused ? ' · Paused' : info.doneToday ? <> · <span className="font-medium text-accent-text">Done today</span></> : ''}</span>
      {card && <span className="mt-2 flex gap-1" aria-hidden="true">{info.strip.map((c) => <i key={c.key} title={`${c.key}: ${DAY_STATE_LABEL[c.state]}`} className={`size-3.5 rounded-[4px] hs-${c.state}`} />)}</span>}
    </span>
    {info.streakN > 0 && !info.paused ? <span aria-label={`Current streak ${info.streakLabel === `${info.streakN} wk` ? `${info.streakN} weeks` : plural(info.streakN)}`} className="flex items-center gap-1 text-[14px] font-semibold tabular-nums text-gold"><Icon name="flame" size={16} />{info.streakLabel}</span> : <span />}
    <span className="text-muted"><Icon name="chevronRight" size={18} /></span>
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

  if (!everyActive.length && !archived.length) return <EmptyState title="Make space for what matters" body="Create your first habit. You can edit its rhythm, track progress and keep its history here." action="Create your first habit" onAction={onCreate} />

  return <>
    {list.searchOpen && !list.editOrder && <div className="mt-3 flex h-12 items-center rounded-[16px] bg-tint pl-4">
      <input autoFocus type="search" value={list.query} onChange={(e) => setList({ query: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setList({ searchOpen: false, query: '' }) }}
        placeholder="Search habits" aria-label="Search habits" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
      <button type="button" aria-label="Close search" onClick={() => setList({ searchOpen: false, query: '' })} className="grid size-12 place-items-center text-muted"><Icon name="close" size={18} /></button>
    </div>}
    {!list.editOrder && <div role="group" aria-label="Filter habits" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
      {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={list.filter === f.id} onClick={() => setList({ filter: f.id })}
        className={`h-10 shrink-0 rounded-[20px] px-4 text-[14px] font-medium ${list.filter === f.id ? 'bg-ink text-on-ink' : 'bg-tint text-muted'}`}>{f.label}</button>)}
    </div>}
    <div role="status" className="sr-only">{announce}</div>
    {list.editOrder && <p className="mt-3 text-[13px] text-muted">Edit order is on. Use the arrows to move habits, then tap Done.</p>}

    {visible.length === 0 ? <p className="py-10 text-center text-[15px] text-muted">No habits match.</p> : <ul className={`mt-4 ${list.view === 'cards' && !list.editOrder ? 'space-y-3' : 'space-y-2'}`}>
      {visible.map((h, i) => <m.li key={h.id} layout={reduced ? false : 'position'} transition={spring.soft}>
        {list.editOrder
          ? <div className="grid min-h-[68px] grid-cols-[auto_1fr_auto_auto] items-center gap-2 rounded-[20px] bg-surface py-2.5 pl-3 pr-2">
            <HabitTile habit={h} size="row" />
            <span className="min-w-0 truncate pl-1 text-[16px] font-medium">{h.name}</span>
            <button type="button" aria-label={`Move ${h.name} up`} disabled={i === 0} onClick={() => move(h.id, -1)} className={chip}><Icon name="chevronUp" size={20} /></button>
            <button type="button" aria-label={`Move ${h.name} down`} disabled={i === visible.length - 1} onClick={() => move(h.id, 1)} className={chip}><Icon name="chevronDown" size={20} /></button>
          </div>
          : <Row habit={h} info={infoFor.get(h.id)!} card={list.view === 'cards'} onOpen={onOpen} />}
      </m.li>)}
    </ul>}

    {archived.length > 0 && !list.editOrder && <div className="mt-5">
      <button type="button" aria-expanded={list.archivedOpen} onClick={() => setList({ archivedOpen: !list.archivedOpen })} className="flex h-10 items-center gap-1.5 rounded-full bg-tint px-4 text-[14px] font-medium text-muted">
        Archived habits · {archived.length} <Icon name={list.archivedOpen ? 'chevronUp' : 'chevronDown'} size={16} />
      </button>
      {list.archivedOpen && <ul className="mt-3 space-y-2">{archived.map((h) => <li key={h.id} className="grid min-h-[64px] grid-cols-[1fr_auto] items-center gap-2 rounded-[20px] bg-surface py-2 pl-3 pr-2 opacity-60">
        <button type="button" data-habit-row={h.id} onClick={() => onOpen(h.id)} className="grid grid-cols-[auto_1fr] items-center gap-3 text-left" aria-label={`${h.name}, archived`}>
          <HabitTile habit={h} size="row" />
          <span className="min-w-0"><span className="block truncate text-[16px] font-medium">{h.name}</span><span className="block text-[13px] text-muted">Archived</span></span>
        </button>
        <button type="button" onClick={() => restore(h)} className="h-10 rounded-full bg-tint px-4 text-[14px] font-medium">Restore</button>
      </li>)}</ul>}
    </div>}
    <RestoreChoiceSheet habit={restoreChoice} data={data} store={store} open={!!restoreChoice} onClose={() => setRestoreChoice(null)} onRestored={(message) => { toast({ message }); setRestoreChoice(null) }} />
  </>
}
