import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Fab } from '../components/Fab'
import { Nav, type TabId } from '../components/Nav'
import { Sheet } from '../components/Sheet'
import { Splash } from '../components/Splash'
import { ToastProvider } from '../components/Toast'
import { useScrollDirection } from '../hooks/useScroll'
import { useOnline } from '../hooks/useLoadingPhase'
import { useBoot } from '../state/boot'
import { HabitsScreen, ProgressScreen, TodayScreen, YouScreen } from './Screens'
import { spring } from '../motion/tokens'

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

export function AppShell() {
  const { state, retry } = useBoot()
  const [minDone, setMinDone] = useState(false)
  const [tab, setTab] = useState<TabId>('today')
  const [adding, setAdding] = useState(false)
  const dir = useScrollDirection()
  useEffect(() => { const t = setTimeout(() => setMinDone(true), SPLASH_MIN_MS); return () => clearTimeout(t) }, [])

  const settings = state.status === 'ready' ? state.data.settings : undefined
  useEffect(() => {
    const root = document.documentElement
    if (!settings || settings.theme === 'device') delete root.dataset.theme
    else root.dataset.theme = settings.theme
  }, [settings])

  const closeAdd = useCallback(() => setAdding(false), [])
  const openAdd = useCallback(() => setAdding(true), [])
  const ready = state.status !== 'loading' && minDone

  return (
    <ToastProvider>
      <div id="page" className="mx-auto max-w-[480px] px-5">
        <OfflinePill />
        {state.status === 'error' ? (
          <main className="pt-24 text-center">
            <h1 className="serif text-[26px] leading-[30px]">Couldn’t open your habits</h1>
            <p className="mx-auto mb-6 mt-2 max-w-[30ch] text-muted">Something stopped the app from reading your saved data. Try again.</p>
            <button onClick={retry} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Try again</button>
          </main>
        ) : state.status === 'ready' && (
          <>
            {tab === 'today' && <TodayScreen name={state.data.settings.name} goTo={setTab} onCreate={openAdd} />}
            {tab === 'habits' && <HabitsScreen onCreate={openAdd} />}
            {tab === 'progress' && <ProgressScreen goTo={setTab} />}
            {tab === 'you' && <YouScreen goTo={setTab} />}
          </>
        )}
      </div>
      <Nav active={tab} onChange={setTab} />
      <Fab hidden={dir === 'down' || tab === 'progress' || tab === 'you'} open={adding} side={settings?.addSide ?? 'right'} onClick={adding ? closeAdd : openAdd} />
      <Sheet open={adding} onClose={closeAdd} title="New habit"
        footer={<button onClick={closeAdd} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Close</button>}>
        <p className="text-muted">The step-by-step flow arrives in Pass 4. This sheet is here to test the motion, the drag to dismiss, and focus handling.</p>
      </Sheet>
      <Splash visible={!ready} />
    </ToastProvider>
  )
}
