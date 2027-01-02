import { MenuButton } from './ui'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useBackLayer } from '../../lib/backstack'
import { useToast } from '../../components/Toast'
import { Icon } from '../../icons'
import { celebrationKey } from '../../domain/habitsView'
import { habitPausedOn } from '../../domain/schedule'
import type { Habit, Season } from '../../domain/types'
import { playSound } from '../../lib/sound'
import { haptic } from '../../lib/haptics'
import { useStore, type Store } from '../../state/store'
import { Screen } from '../Screens'
import { BulkBar } from './BulkBar'
import { HabitDetail } from './HabitDetail'
import { HabitList, initialListState, type ListState } from './HabitList'
import { SeasonDetail } from './SeasonDetail'
import { SeasonEditor } from './SeasonEditor'
import { SeasonsView } from './Seasons'
import { chip, TODAY } from './ui'
import templatesArt from '../../assets/sunrise.webp'

const Celebration = lazy(() => import('./Celebration'))

type Segment = 'habits' | 'seasons'
type Page = { kind: 'list' } | { kind: 'habit'; id: string } | { kind: 'season'; id: string }

export function HabitsScreen({ onSegment, onCreate, onEdit, store, onCreateTemporary, onSubpage, openHabitId, onOpenedHabit, startOnSeasons, onOpenedSeasons, startOnArchived, onOpenedArchived, resetSignal, onCelebrating, startOnPaused, onOpenedPaused, onTemplates }: {
  onTemplates?: () => void
  startOnPaused?: boolean; onOpenedPaused?: () => void
  onCreate: () => void; onEdit: (habit: Habit) => void; store: Store; onCreateTemporary: (seasonId: string) => void
  /** Tells the shell which list is showing (Habits or Seasons), for the page background. */
  onSegment?: (s: 'habits' | 'seasons') => void
  /** Tells the shell when the Add button should step aside: a detail is open, Seasons is showing, or Edit order is on. */
  onSubpage?: (open: boolean) => void
  /** Open this habit's detail on arrival (from a Progress bar). */
  openHabitId?: string | null
  onOpenedHabit?: () => void
  /** Open on the Seasons list on arrival (from You). */
  startOnSeasons?: boolean
  onOpenedSeasons?: () => void
  /** Open with Archived habits expanded on arrival (from You). */
  startOnArchived?: boolean
  onOpenedArchived?: () => void
  /** Changes each time the Habits tab is tapped again; a detail then returns to the list. */
  resetSignal?: number
  /** Told whether the streak milestone sheet is up, so other celebrations wait for it. */
  onCelebrating?: (on: boolean) => void
}) {
  const { data } = useStore(store)
  const toast = useToast()
  const reduced = useReducedMotion()
  const today = TODAY()
  const [segment, setSegment] = useState<Segment>(startOnSeasons ? 'seasons' : 'habits')
  const [list, setListState] = useState<ListState>({ ...initialListState, archivedOpen: !!startOnArchived, filter: startOnPaused ? 'paused' : initialListState.filter })
  const setList = useCallback((patch: Partial<ListState>) => setListState((v) => ({ ...v, ...patch })), [])
  const [page, setPage] = useState<Page>(() => openHabitId ? { kind: 'habit', id: openHabitId } : { kind: 'list' })
  const [editingSeason, setEditingSeason] = useState<Season | null>(null)
  const [seasonEditorOpen, setSeasonEditorOpen] = useState(false)
  const [celebration, setCelebration] = useState<{ milestone: number; particles: number; newBest: boolean; habitName: string } | null>(null)
  const [popBadge, setPopBadge] = useState<number | null>(null)
  const [announce, setAnnounce] = useState('')
  const celebrated = useRef(new Set<string>())
  const scrollTop = useRef(0)
  const lastRow = useRef<string | null>(null)
  const segmentRefs = useRef<Record<Segment, HTMLButtonElement | null>>({ habits: null, seasons: null })

  useEffect(() => { if (startOnSeasons) onOpenedSeasons?.() }, [startOnSeasons, onOpenedSeasons])
  useEffect(() => { if (startOnPaused) onOpenedPaused?.() }, [startOnPaused, onOpenedPaused])
  useEffect(() => { if (startOnArchived) onOpenedArchived?.() }, [startOnArchived, onOpenedArchived])
  useEffect(() => { if (openHabitId) onOpenedHabit?.() }, [openHabitId, onOpenedHabit])

  const scroller = () => document.getElementById('scroller')
  const openHabit = useCallback((id: string) => { scrollTop.current = scroller()?.scrollTop ?? 0; lastRow.current = id; setPage({ kind: 'habit', id }) }, [])
  const closePage = useCallback(() => setPage({ kind: 'list' }), [])
  const inDetail = page.kind !== 'list'
  useBackLayer(inDetail, closePage)
  useEffect(() => { onSegment?.(segment); return () => onSegment?.('habits') }, [segment, onSegment])
  useEffect(() => { onSubpage?.(inDetail || segment === 'seasons' || list.editOrder || list.selecting); return () => onSubpage?.(false) }, [inDetail, segment, list.editOrder, list.selecting, onSubpage])

  // Select mode ends with Back, with Done, after an action, and whenever the list is left.
  const exitSelect = useCallback(() => { setListState((v) => ({ ...v, selecting: false, selectKind: 'active', selected: [] })); setAnnounce('Select mode off') }, [])
  useBackLayer(list.selecting, exitSelect)
  useEffect(() => { if (list.selecting && (segment !== 'habits' || inDetail)) exitSelect() }, [list.selecting, segment, inDetail, exitSelect])

  // Returning to the list restores its scroll position and puts focus back on the row that opened the detail.
  const wasDetail = useRef(inDetail)
  useLayoutEffect(() => {
    // A habit opens at its top, not at the list's scroll position.
    if (!wasDetail.current && inDetail) { const el = scroller(); if (el) el.scrollTop = 0 }
    if (wasDetail.current && !inDetail) {
      const el = scroller(); if (el) el.scrollTop = scrollTop.current
      const row = lastRow.current && document.querySelector<HTMLElement>(`[data-habit-row="${lastRow.current}"]`)
      if (row) row.focus({ preventScroll: true })
    }
    wasDetail.current = inDetail
  }, [inDetail])

  // Compared by value: effects run again each time a kept tab is shown.
  const seenReset = useRef(resetSignal)
  useEffect(() => { if (seenReset.current === resetSignal) return; seenReset.current = resetSignal; closePage() }, [resetSignal, closePage])

  const selectedHabit = page.kind === 'habit' ? data.habits.find((h) => h.id === page.id) : undefined
  const selectedSeason = page.kind === 'season' ? data.seasons.find((s) => s.id === page.id) : undefined
  useEffect(() => { if (page.kind === 'habit' && !selectedHabit) setPage({ kind: 'list' }) }, [page, selectedHabit])
  useEffect(() => { if (page.kind === 'season' && !selectedSeason) setPage({ kind: 'list' }) }, [page, selectedSeason])

  const celebrate = useCallback((h: Habit, milestone: number, start: string, newBest = false): boolean => {
    const key = celebrationKey(h.id, milestone, start)
    if (celebrated.current.has(key)) return false // the same run never celebrates the same badge twice
    celebrated.current.add(key)
    // These streaks are also badges. This moment is their celebration, so the badge ceremony must not repeat it.
    if (milestone === 7 || milestone === 30 || milestone === 100) void store.markRewardsSeen({ badges: [`streak-${milestone}`] })
    const reward = store.getSnapshot().data.settings.reward
    if (reward === 'quiet') return false
    haptic(store.getSnapshot().data.settings.haptics, 'success')
    playSound(store.getSnapshot().data.settings.sound, 'milestone')
    setCelebration({ milestone, particles: reward === 'full' ? 12 : 8, newBest, habitName: h.name })
    return true
  }, [store])
  useEffect(() => { onCelebrating?.(!!celebration); return () => onCelebrating?.(false) }, [celebration, onCelebrating])
  const closeCelebration = useCallback(() => {
    setCelebration((c) => { if (c) { setPopBadge(c.milestone); setTimeout(() => setPopBadge(null), 700) } return null })
  }, [])

  const active = data.habits.filter((h) => !h.archivedAt)
  const paused = active.filter((h) => habitPausedOn(h, today)).length
  const subtitle = list.selecting ? `${list.selected.length} selected` : segment === 'habits' ? `${active.length - paused} active${paused ? ` · ${paused} paused` : ''}` : 'Periods for focused growth'

  const onSegmentKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const order: Segment[] = ['habits', 'seasons']
    const i = order.indexOf(segment)
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % 2 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i + 1) % 2 : e.key === 'Home' ? 0 : e.key === 'End' ? 1 : -1
    if (next < 0) return
    e.preventDefault(); setSegment(order[next]); segmentRefs.current[order[next]]?.focus()
  }

  const startSelect = () => { setList({ selecting: true, selectKind: 'active', selected: [], editOrder: false, searchOpen: false }); setAnnounce('Select mode on. None selected') }
  const toggleEdit = () => { const on = !list.editOrder; setList({ editOrder: on, searchOpen: false }); setAnnounce(`Edit order ${on ? 'on' : 'off'}`) }
  const openSeasonEditor = (s: Season | null) => { setEditingSeason(s); setSeasonEditorOpen(true) }

  return <Screen id="habits">
    <AnimatePresence mode="wait" initial={false}>
      {page.kind === 'list' && <m.div key="list" initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .25 }}>
        <header className="flex items-end justify-between gap-3 pt-7">
          <div className="on-photo min-w-0"><h1 className="serif text-[34px] leading-[38px]">Habits</h1><p className="mt-1 text-[14px] leading-5 text-muted">{subtitle}</p></div>
          {segment === 'habits' && <div className="flex shrink-0 items-center gap-2">
            {list.selecting ? <button type="button" onClick={exitSelect} className="h-8 rounded-[12px] bg-ink px-4 text-[13px] font-semibold text-on-ink">Done</button> : <>
            {list.editOrder
              ? <button type="button" onClick={toggleEdit} className="h-11 rounded-[14px] bg-ink px-4 text-[13px] font-semibold text-on-ink">Done</button>
              : <>
                <button type="button" aria-label="Search habits" aria-expanded={list.searchOpen} onClick={() => setList({ searchOpen: !list.searchOpen, query: list.searchOpen ? '' : list.query })} className={chip}><Icon name="search" size={20} /></button>
                <div data-tour="select"><MenuButton label="List options" items={[
                  { label: list.view === 'rows' ? 'Switch to cards' : 'Switch to compact rows', onSelect: () => setList({ view: list.view === 'rows' ? 'cards' : 'rows' }) },
                  { label: 'Select', onSelect: startSelect },
                  { label: 'Edit order', onSelect: toggleEdit },
                ]} /></div>
              </>}
            </>}
          </div>}
        </header>
        <div role="status" className="sr-only">{announce}</div>
        <div className="mb-3 mt-4 grid grid-cols-2 gap-1 rounded-[16px] bg-tint p-1" role="tablist" aria-label="Habits sections">
          {(['habits', 'seasons'] as Segment[]).map((item) => <button key={item} ref={(n) => { segmentRefs.current[item] = n }} id={`habits-tab-${item}`} type="button" role="tab" aria-selected={segment === item} aria-controls={`habits-tabpanel-${item}`} tabIndex={segment === item ? 0 : -1} onKeyDown={onSegmentKey} onClick={() => setSegment(item)}
            className={`h-10 rounded-[12px] text-[15px] font-medium capitalize ${segment === item ? 'bg-surface text-ink shadow-[0_2px_8px_-3px_rgb(15_27_51/0.3)]' : 'text-muted'}`}>{item}</button>)}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <m.div key={segment} role="tabpanel" id={`habits-tabpanel-${segment}`} aria-labelledby={`habits-tab-${segment}`} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .3, ease: [0.2, 0.8, 0.2, 1] }}>
            {segment === 'habits'
              ? <>{onTemplates && <button type="button" onClick={onTemplates} className="tpl-entry mb-3 flex min-h-[72px] w-full items-center gap-3 rounded-[16px] px-3 text-left text-white" style={{ backgroundImage: `linear-gradient(90deg, rgb(6 12 26 / .8), rgb(6 12 26 / .15)), url(${templatesArt})` }}><span className="grid size-11 shrink-0 place-items-center rounded-full border border-white/30 bg-white/10"><Icon name="grid" /></span><span className="min-w-0 flex-1"><span className="serif block text-[19px] leading-6">Templates</span><span className="block text-xs text-white/85">Ready-made habit sets</span></span><Icon name="chevronRight" /></button>}<HabitList data={data} store={store} today={today} list={list} setList={setList} onOpen={openHabit} onCreate={onCreate} /></>
              : <SeasonsView data={data} store={store} today={today} onOpenSeason={(id) => setPage({ kind: 'season', id })} />}
          </m.div>
        </AnimatePresence>
      </m.div>}
      {page.kind === 'habit' && selectedHabit && <m.div key={`habit-${selectedHabit.id}`} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: .32, ease: [0.2, 0.8, 0.2, 1] }}>
        <HabitDetail habit={selectedHabit} data={data} store={store} today={today} onBack={closePage} onEdit={onEdit} celebrate={celebrate} popBadge={popBadge} />
      </m.div>}
      {page.kind === 'season' && selectedSeason && <m.div key={`season-${selectedSeason.id}`} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: .3 }}>
        <SeasonDetail season={selectedSeason} data={data} store={store} onBack={closePage} onEdit={openSeasonEditor} onCreateTemporary={onCreateTemporary} onToast={(message) => toast({ message })} />
      </m.div>}
    </AnimatePresence>
    {list.selecting && segment === 'habits' && page.kind === 'list' && <BulkBar data={data} store={store} today={today} selected={list.selected} kind={list.selectKind} onExit={exitSelect} />}
    <SeasonEditor open={seasonEditorOpen} onClose={() => setSeasonEditorOpen(false)} store={store} existing={editingSeason} data={data} onSaved={(id) => { setSegment('seasons'); setPage({ kind: 'season', id }) }} />
    {celebration && <Suspense fallback={null}><Celebration milestone={celebration.milestone} particles={celebration.particles} newBest={celebration.newBest} habitName={celebration.habitName} sound={data.settings.sound} userName={data.settings.name.trim() || undefined} onClose={closeCelebration} /></Suspense>}
  </Screen>
}
