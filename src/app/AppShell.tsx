import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Fab } from '../components/Fab'
import { Sheet } from '../components/Sheet'
import { Nav, type TabId } from '../components/Nav'
import { Splash } from '../components/Splash'
import { applyTheme } from '../lib/theme'
import { ToastProvider, useToast } from '../components/Toast'
import { useScrollDirection } from '../hooks/useScroll'
import { useOnline } from '../hooks/useLoadingPhase'
import { useNow } from '../hooks/useNow'
import { useBoot } from '../state/boot'
import { sampleData } from '../state/samples'
import { emptyData, type Data, type TimerState } from '../domain/types'
import { toKey } from '../domain/dates'
import { buildDay, makeCtx } from '../domain/today'
import { doneLabel, headerProgress } from './dayProgress'
const BootRestore = lazy(() => import('./BootRestore').then((m) => ({ default: m.BootRestore })))
const YouScreen = lazy(() => import('./you/YouScreen').then((m) => ({ default: m.YouScreen })))
import { ProgressScreen } from './progress/ProgressScreen'
import { HabitsScreen } from './habits/HabitsScreen'
import { TodayScreen } from './today/TodayScreen'
import { ChallengeCloseout } from './challenges/ChallengeCloseout'
import { Store, useStore } from '../state/store'
import type { TelosDB } from '../state/db'
import { spring } from '../motion/tokens'
const AddHabitSheet = lazy(() => import('./add/AddHabitSheet').then((module) => ({ default: module.AddHabitSheet })))

/** A designed brand beat on a cold start. Longer loads keep the splash until data and fonts are ready. */
const SPLASH_MIN_MS = 700

function OfflinePill() {
  const online = useOnline()
  return (
    <AnimatePresence>
      {!online && (
        <m.div key="offline" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0, transition: spring.soft }} exit={{ opacity: 0 }}
          className="fixed left-1/2 top-[calc(var(--safe-t)+8px)] z-[25] -translate-x-1/2 rounded-full bg-tint px-3 py-1 text-xs font-medium text-muted">
          Offline
        </m.div>
      )}
    </AnimatePresence>
  )
}

/** Development-only sample data remains available until Pass 4 is fully verified. */
function TestTools({ store, onDone }: { store: Store; onDone: () => void }) {
  const today = toKey(new Date())
  const settings = store.getSnapshot().data.settings
  const load = (kind: 'short' | 'full') => { void store.replaceData(sampleData(kind, today, settings)); onDone() }
  const btn = 'min-h-14 w-full rounded-control bg-tint px-4 text-left font-semibold active:scale-[0.98]'
  return <div className="grid gap-3 p-5">
    <p className="text-sm leading-6 text-muted">Temporary fixtures for checking Today while Pass 4 is being verified. The seven-habit set includes history and a Season card.</p>
    <button type="button" className={btn} onClick={() => load('short')}>Load 4 sample habits<span className="block text-sm font-normal text-muted">One calm list, no section headings</span></button>
    <button type="button" className={btn} onClick={() => load('full')}>Load 7 sample habits<span className="block text-sm font-normal text-muted">Now, Later today and Done, plus a Season card</span></button>
    <button type="button" className={btn} onClick={() => { void store.replaceData({ ...emptyData(), settings }); onDone() }}>Clear all habits</button>
  </div>
}

function Ready({ db, data, timer }: { db: TelosDB; data: Data; timer: TimerState | null }) {
  const toast = useToast()
  const [store] = useState(() => new Store(db, data, timer, () => toast({ message: 'Couldn’t save that. Try again.' })))
  const { data: live } = useStore(store)
  const [tab, setTab] = useState<TabId>('today')
  const [adding, setAdding] = useState(false)
  const [habitsSub, setHabitsSub] = useState(false)
  const [hasOpenedAdd, setHasOpenedAdd] = useState(false)
  const [testToolsOpen, setTestToolsOpen] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  /** Set when a Progress bar asks to open a habit; Habits reads it once on arrival. */
  const [habitToOpen, setHabitToOpen] = useState<string | null>(null)
  /** Set when the Today card or the close-out sheet asks to open a challenge; Progress reads it once on arrival. */
  const [challengeToOpen, setChallengeToOpen] = useState<string | null>(null)
  const openChallenge = useCallback((id: string) => { setChallengeToOpen(id); setTab('progress') }, [])
  /** Set when You asks for Seasons; Habits opens on its Seasons list once. */
  const [seasonsFirst, setSeasonsFirst] = useState(false)
  const [archivedFirst, setArchivedFirst] = useState(false)
  const [temporarySeasonId, setTemporarySeasonId] = useState('')
  const dir = useScrollDirection()
  const settings = live.settings
  const minute = useNow(30_000)
  const todayKey = toKey(new Date(minute))
  const todayView = useMemo(() => buildDay(live, todayKey, todayKey, makeCtx(live)), [live, todayKey])
  const progress = headerProgress(todayView)
  const todayLabel = doneLabel(todayView, false, ' today')

  useEffect(() => {
    void store.reconcileSeasonLifecycle(toKey(new Date())).catch(() => toast({ message: 'Couldn’t update an ended Season. Try again.' }))
  }, [store, toast])

  // Challenges settle on open and again when the day rolls over. Idempotent, so a failed run simply retries next time.
  useEffect(() => {
    void store.reconcileChallenges(todayKey).catch(() => {})
  }, [store, todayKey])

  useEffect(() => {
    applyTheme(settings.theme)
  }, [settings.theme])

  const closeAdd = useCallback(() => { setAdding(false); setEditing(null); setTemporarySeasonId('') }, [])
  const openAdd = useCallback(() => { setEditing(null); setTemporarySeasonId(''); setHasOpenedAdd(true); setAdding(true) }, [])
  const edit = useCallback((id: string) => { setEditing(id); setTemporarySeasonId(''); setHasOpenedAdd(true); setAdding(true) }, [])
  const createTemporary = useCallback((seasonId: string) => { setEditing(null); setTemporarySeasonId(seasonId); setHasOpenedAdd(true); setAdding(true) }, [])

  return (
    <>
      <div id="scroller">
      <div id="page" className="mx-auto max-w-[480px] px-5">
        <OfflinePill />
        {tab === 'today' && <TodayScreen store={store} goTo={setTab} onCreate={openAdd} onEdit={edit} showTestTools={import.meta.env.DEV} onTestTools={() => setTestToolsOpen(true)} onOpenChallenge={openChallenge} />}
        {tab === 'habits' && <HabitsScreen store={store} onCreate={openAdd} onEdit={(habit) => edit(habit.id)} onCreateTemporary={createTemporary} progress={progress} todayLabel={todayLabel} onSubpage={setHabitsSub} openHabitId={habitToOpen} onOpenedHabit={() => setHabitToOpen(null)} startOnArchived={archivedFirst} onOpenedArchived={() => setArchivedFirst(false)} startOnSeasons={seasonsFirst} onOpenedSeasons={() => setSeasonsFirst(false)} />}
        {tab === 'progress' && <ProgressScreen goTo={setTab} progress={progress} todayLabel={todayLabel} data={live} today={todayKey} onOpenHabit={(id) => { setHabitToOpen(id); setTab('habits') }} store={store} openChallengeId={challengeToOpen} onOpenedChallenge={() => setChallengeToOpen(null)} />}
        {tab === 'you' && <Suspense fallback={null}><YouScreen store={store} progress={progress} onOpenSeasons={() => { setSeasonsFirst(true); setTab('habits') }} onOpenArchived={() => { setArchivedFirst(true); setTab('habits') }} /></Suspense>}
      </div>
      </div>
      <Nav active={tab} onChange={setTab} />
      <ChallengeCloseout data={live} store={store} today={todayKey} onView={openChallenge} />
      <Fab hidden={dir === 'down' || tab === 'progress' || tab === 'you' || (tab === 'habits' && habitsSub)} open={adding} side={settings.addSide} onClick={adding ? closeAdd : openAdd} />
      {import.meta.env.DEV && <Sheet open={testToolsOpen} onClose={() => setTestToolsOpen(false)} title="Test data" footer={<button type="button" onClick={() => setTestToolsOpen(false)} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Close</button>}><TestTools store={store} onDone={() => setTestToolsOpen(false)} /></Sheet>}
      {hasOpenedAdd && <Suspense fallback={null}><AddHabitSheet open={adding} onClose={closeAdd} store={store} habit={editing ? live.habits.find((h) => h.id === editing) ?? null : null} onViewHabits={() => setTab('habits')} initialSeasonId={temporarySeasonId} /></Suspense>}
    </>
  )
}

export function AppShell() {
  const { state, retry } = useBoot()
  const [minDone, setMinDone] = useState(false)
  useEffect(() => { const t = setTimeout(() => setMinDone(true), SPLASH_MIN_MS); return () => clearTimeout(t) }, [])
  const ready = state.status !== 'loading' && minDone

  return (
    <ToastProvider>
      {state.status === 'error' && (
        <div id="page" className="mx-auto max-w-[480px] px-5">
          <main className="pt-24 text-center">
            <h1 className="serif text-[26px] leading-[30px]">Couldn’t open your habits</h1>
            <p className="mx-auto mb-6 mt-2 max-w-[30ch] text-muted">Something stopped the app from reading your saved data. Try again.</p>
            <button onClick={retry} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Try again</button>
            <Suspense fallback={null}><BootRestore onDone={retry} /></Suspense>
          </main>
        </div>
      )}
      {state.status === 'ready' && <Ready db={state.db} data={state.data} timer={state.timer} />}
      <Splash visible={!ready} />
    </ToastProvider>
  )
}
