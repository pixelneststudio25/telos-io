import { AddMenu } from '../components/AddMenu'
import { useStageBusy } from '../lib/stage'
import { readPending } from '../lib/googlePending'
import { SIGN_IN_FAILED } from '../components/GoogleButton'
import { signInConfigured, useAccount } from '../lib/account'
import { startTabHistory } from '../lib/backstack'
import { recolouredDefaults } from '../domain/palette'
import { Activity, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode , useLayoutEffect } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Fab } from '../components/Fab'
import { Sheet } from '../components/Sheet'
import { Nav, type TabId } from '../components/Nav'
import { holdBoot, releaseBoot, RESTORING } from '../lib/bootScreen'
import { hasYouTarget, setYouTarget } from '../lib/youTarget'
import { useKeptTabs } from './useKeptTabs'
import { Splash } from '../components/Splash'
import { applyTheme } from '../lib/theme'
import { NOTICE_SLOT, ToastProvider, useToast } from '../components/Toast'
import { InnerScreens } from '../components/inner'
import { createPortal } from 'react-dom'
import { useScrollDirection } from '../hooks/useScroll'
import { useOnline } from '../hooks/useLoadingPhase'
import { useNow } from '../hooks/useNow'
import { useBoot } from '../state/boot'
import { sampleData } from '../state/samples'
import { emptyData, type Data, type TimerState } from '../domain/types'
import type { CeremonyPlan } from '../domain/rewards'
import { seasonStatus } from '../domain/habitsView'
import { AppBackground } from '../components/AppBackground'
import type { BackgroundContext } from '../lib/backgrounds'
import { toKey } from '../domain/dates'
import { isOnboarded } from '../domain/onboarding'
import { buildDay, makeCtx } from '../domain/today'
import { doneLabel, headerProgress } from './dayProgress'
const TAB_ORDER: TabId[] = ['today', 'habits', 'progress', 'leagues', 'you']

export const HabitsScreen = lazyScreen(() => import('./habits/HabitsScreen').then((m) => m.HabitsScreen))
const YouScreen = lazyScreen(() => import('./you/YouScreen').then((m) => m.YouScreen))
export const ProgressScreen = lazyScreen(() => import('./progress/ProgressScreen').then((m) => m.ProgressScreen))
const BootRestore = lazy(() => import('./BootRestore').then((m) => ({ default: m.BootRestore })))
const OnboardingFlow = lazy(() => import('./onboarding/OnboardingFlow').then((m) => ({ default: m.OnboardingFlow })))
import { lazyScreen } from './lazyScreen'
import { TodayScreen } from './today/TodayScreen'
import { ChallengeCloseout } from './challenges/ChallengeCloseout'
import { useReflect } from './reflect/useReflect'
import { CHALLENGE_PROMPT_ID } from '../domain/reflectMoments'
import { Store, useStore } from '../state/store'
import type { TelosDB } from '../state/db'
import { spring } from '../motion/tokens'
import { registerServiceWorker } from '../lib/sw'
import { installDismissed, installMode, isStandalone } from '../lib/install'
import { INSTALL_OFFER_DELAY_MS, choosePrompt } from '../lib/installPrompt'
import { currentNotifyInput, markNotifyAsked } from '../lib/notifyAsk'
import { claimSessionPrompt, sessionPromptFree } from '../lib/sessionPrompt'
import { InstallPrompt } from './InstallPrompt'
import { NotifyAsk } from './NotifyAsk'
import { wantsWelcome } from '../lib/welcome'
import { isNative } from '../lib/native'
import { UpdateNotice } from './UpdateNotice'
import { captureInvite, OPEN_LEAGUES, readInvite } from '../lib/invite'
import { markNewsSeen, pendingNews } from '../lib/whatsNewSeen'
import type { WhatsNewEntry } from './you/whatsNew'
import { runLaunchShortcut } from './shortcuts'
import { startTour, tourActive } from '../lib/tour'
import { OPEN_HELP } from '../lib/help'
const SetupQuestions = lazy(() => import('./christian/SetupQuestions').then((m) => ({ default: m.SetupQuestions })))
const Tour = lazy(() => import('./tour/Tour').then((m) => ({ default: m.Tour })))
const Spotlight = lazy(() => import('./tour/Tour').then((m) => ({ default: m.Spotlight })))
const TemplatesScreen = lazy(() => import('./templates/TemplatesScreen'))
const OFFER_KEY = 'telos.tourOffered'
const QuoteMomentHost = lazy(() => import('./rewards/QuoteMoment'))
const Moment = lazy(() => import('../components/Moment').then((m) => ({ default: m.Moment })))
const BadgeCeremony = lazy(() => import('./rewards/BadgeCeremony').then((m) => ({ default: m.BadgeCeremony })))
const AddHabitSheet = lazy(() => import('./add/AddHabitSheet').then((module) => ({ default: module.AddHabitSheet })))

/** A designed brand beat on a cold start. Longer loads keep the splash until data and fonts are ready. */
const SPLASH_MIN_MS = 200

captureInvite()
const LeaguesScreen = lazy(() => import('./leagues/LeaguesScreen').then((m) => ({ default: m.LeaguesScreen })))
const HelpScreen = lazy(() => import('./help/HelpScreen'))
const WhatsNewSheet = lazy(() => import('./WhatsNewSheet').then((m) => ({ default: m.WhatsNewSheet })))
const NOTICE = 'pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-card border border-[var(--line)] bg-surface py-3 pl-4 pr-3 text-sm font-medium text-ink shadow-[var(--shadow-float)]'

/** Puts a notice in the stack above the bottom bar. Renders in place when there is no stack. */
function Notice({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlot(document.getElementById(NOTICE_SLOT)) }, [])
  return slot ? createPortal(children, slot) : <>{children}</>
}

function OfflinePill() {
  const online = useOnline()
  return (
    <Notice>
      <AnimatePresence>
        {!online && (
          <m.div key="offline" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: spring.soft }} exit={{ opacity: 0 }} className={NOTICE}>
            You’re offline. Telos still works.
          </m.div>
        )}
      </AnimatePresence>
    </Notice>
  )
}

/** Shown when a newer version of Telos has been downloaded. Nothing reloads until the person taps Refresh. */
export function UpdateBanner({ onRefresh }: { onRefresh: (() => void) | null }) {
  // Later hides the card until the next launch.
  const [later, setLater] = useState(false)
  return (
    <Notice>
      <AnimatePresence>
        {onRefresh && !later && (
          <m.div key="update" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: spring.soft }} exit={{ opacity: 0 }} className={NOTICE}>
            <span className="min-w-0 flex-1">A fresh Telos is ready</span>
            <button type="button" onClick={() => setLater(true)} className="min-h-11 px-2 font-semibold text-muted">Later</button>
            <button type="button" onClick={onRefresh} className="min-h-11 rounded-control bg-ink px-4 font-semibold text-on-ink">Refresh</button>
          </m.div>
        )}
      </AnimatePresence>
    </Notice>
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

function Ready({ db, data, timer, revealed, askSetup }: { db: TelosDB; data: Data; timer: TimerState | null; revealed: boolean; askSetup: boolean }) {
  const toast = useToast()
  /** True when this launch began in setup, so the app fades in once setup is done instead of cutting. */
  const cameFromSetup = useRef(!isOnboarded(data))
  const [store] = useState(() => new Store(db, data, timer, () => toast({ message: 'Couldn’t save that. Try again.' })))
  const { data: live } = useStore(store)
  // Sync runs only while signed in, and its code loads only then.
  const accountId = useAccount()?.id
  useEffect(() => {
    if (!accountId || !signInConfigured()) return
    let stop: (() => void) | undefined
    let alive = true
    void Promise.all([import('../lib/sync'), import('../lib/authClient')]).then(([s, a]) => { if (alive) stop = s.startSync(store, accountId, a.supabaseRemote()) }).catch(() => {})
    return () => { alive = false; stop?.() }
  }, [store, accountId])
  // Back from Google: finish signing in wherever the app happens to open, then return to where it started.
  const [returning] = useState(readPending)
  useEffect(() => {
    if (!returning) return
    const failed = () => { releaseBoot('signin'); toast({ message: SIGN_IN_FAILED }) }
    if (location.hash.includes('id_token=')) holdBoot('signin', RESTORING)
    void import('../lib/googleRedirect').then((g) => g.finishGoogle()).then((ok) => { if (ok === false) failed(); else if (ok === null) releaseBoot('signin') }, failed)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const fromAccount = returning?.from === 'account'
  const [tab, setTabRaw] = useState<TabId>(fromAccount ? 'you' : 'today')
  const [openAccount, setOpenAccount] = useState(fromAccount)
  const tabRef = useRef<TabId>('today')
  tabRef.current = tab
  const history_ = useRef<ReturnType<typeof startTabHistory> | null>(null)
  /** Every deliberate tab change is a history entry, so Back returns to the tab you came from. */
  const setTab = useCallback((t: TabId) => {
    if (t === tabRef.current) return
    history_.current?.record(t)
    tabRef.current = t
    setTabRaw(t)
  }, [])
  const [adding, setAdding] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [habitsSub, setHabitsSub] = useState(false)
  const [innerCount, setInnerCount] = useState(0)
  const enterInner = useCallback(() => { setInnerCount((n) => n + 1); return () => setInnerCount((n) => n - 1) }, [])
  const inner = innerCount > 0
  // Without the bar, only the phone's safe area is kept free at the bottom.
  useEffect(() => { document.documentElement.toggleAttribute('data-inner', inner) }, [inner])
  const [habitsView, setHabitsView] = useState<'habits' | 'seasons'>('habits')
  /** Bumped when the Habits tab is tapped while already open, so an open detail returns to the list. */
  const [habitsReset, setHabitsReset] = useState(0)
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
  const [pausedFirst, setPausedFirst] = useState(false)
  const [replaying, setReplaying] = useState(false)
  /** The app tour runs only when this device has an active one (after first-run setup, or Replay tour). Loaded on demand. */
  const [tourOn, setTourOn] = useState(tourActive)
  /** Bumped by Replay tour so a running tour restarts from step one. */
  const [tourRun, setTourRun] = useState(0)
  /** True while a tour mark is on screen: the install and reminders offers wait for it. */
  const [tourShowing, setTourShowing] = useState(false)
  const [temporarySeasonId, setTemporarySeasonId] = useState('')
  const dir = useScrollDirection()
  const settings = live.settings
  const onboarded = isOnboarded(live)
  const minute = useNow(30_000)
  const todayKey = toKey(new Date(minute))
  const hour = new Date(minute).getHours()
  const seasonTheme = useMemo(() => live.seasons.filter((s) => seasonStatus(s, todayKey) === 'active').sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0]?.theme ?? null, [live.seasons, todayKey])
  const fresh = (tab === 'habits' && (!!habitToOpen || pausedFirst || archivedFirst || seasonsFirst)) || (tab === 'progress' && !!challengeToOpen) || (tab === 'you' && (openAccount || hasYouTarget()))
  const tabs = useKeptTabs(tab, inner || (tab !== 'habits' && habitsSub), fresh)
  // Each tab keeps its own place on the page.
  const places = useRef<Partial<Record<TabId, number>>>({})
  useLayoutEffect(() => {
    const el = document.getElementById('scroller')
    if (!el) return
    el.scrollTop = places.current[tab] ?? 0
    const remember = () => { places.current[tab] = el.scrollTop }
    el.addEventListener('scroll', remember, { passive: true })
    return () => el.removeEventListener('scroll', remember)
  }, [tab])
  const bgCtx = useMemo<BackgroundContext>(() => ({ tab: tab === 'leagues' ? 'progress' : tab, hour, habitsView, activeSeasonTheme: seasonTheme ? seasonTheme : live.seasons.some((s) => seasonStatus(s, todayKey) === 'active') ? 'fresh' : null }), [tab, hour, habitsView, seasonTheme, live.seasons, todayKey])
  const todayView = useMemo(() => buildDay(live, todayKey, todayKey, makeCtx(live)), [live, todayKey])
  const progress = headerProgress(todayView)
  const todayLabel = doneLabel(todayView, false, ' today')
  const [pickingFaith, setPickingFaith] = useState(false)
  const asking = askSetup && onboarded && settings.christian === undefined

  // Setup marks the tour just before it saves, so it is there the moment the app appears.
  useEffect(() => { if (onboarded) setTourOn(tourActive()) }, [onboarded])

  useEffect(() => {
    void store.reconcileSeasonLifecycle(toKey(new Date())).catch(() => toast({ message: 'Couldn’t update an ended Season. Try again.' }))
  }, [store, toast])

  // Challenges settle on open and again when the day rolls over. Idempotent, so a failed run simply retries next time.
  useEffect(() => {
    void store.reconcileChallenges(todayKey).catch(() => {})
  }, [store, todayKey])

  useEffect(() => {
    const h = startTabHistory({
      first: 'today',
      onTab: (t) => { tabRef.current = t as TabId; setTabRaw(t as TabId) },
      onArm: () => toast({ message: 'Press back again to exit' }),
    })
    history_.current = h
    return () => { h.stop(); history_.current = null }
  }, [toast])

  // One-time: habits that all still share the old default blue are spread over the colour palette.
  useEffect(() => {
    try { if (localStorage.getItem('telos.recoloured1')) return; localStorage.setItem('telos.recoloured1', '1') } catch { return }
    for (const h of recolouredDefaults(live.habits)) store.updateHabit(h)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Load the Add habit sheet quietly once the app is idle, so the first tap opens it at once.
  useEffect(() => {
    const warm = () => { void import('./add/AddHabitSheet').then(() => setHasOpenedAdd(true)) }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(warm, { timeout: 3000 }); return () => w.cancelIdleCallback?.(id) }
    const t = setTimeout(warm, 1500); return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    applyTheme(settings.theme)
  }, [settings.theme])

  // Reminders: keep the server's schedule in step and react to pushes. Loaded on demand to keep the first load light.
  useEffect(() => {
    let stops: Array<() => void> = []
    let live = true
    void import('../lib/pushSync').then((m) => { if (live) stops = [m.startPushSync(store), m.listenForPush(store)] })
    return () => { live = false; stops.forEach((stop) => stop()) }
  }, [store])

  // Anyone who already had habits or history before setup existed is saved as set up, so the flag is never guessed again.
  useEffect(() => {
    if (onboarded && live.settings.onboarded === undefined) void store.updateSettings({ onboarded: true })
  }, [store, onboarded, live.settings.onboarded])

  // Keep the app for offline use and learn when a newer version is waiting. Runs during setup too, so a first visit is saved.
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null)
  useEffect(() => registerServiceWorker({ onUpdate: (apply) => setApplyUpdate(() => apply) }), [])

  // After a completion, at most one thing may interrupt per session: the install offer (or the iPhone guide) first, then,
  // in the installed app, the reminders ask. Never stacked on another sheet, never inside the 30-day pause.
  const [installOpen, setInstallOpen] = useState(false)
  const [notifyOpen, setNotifyOpen] = useState(false)

  // Badge ceremony (Pass 9). A reward, not a request: it never claims the session, it waits while anything else is on screen,
  // and while it is open the install and reminders offers wait for it. Nothing is lost by waiting: a badge stays pending until shown.
  const [ceremony, setCeremony] = useState<{ plan: CeremonyPlan; open: boolean } | null>(null)
  const ceremonyOpen = useRef(false)
  const [levelUp, setLevelUp] = useState<{ to: number } | null>(null)
  const levelUpOpen = useRef(false)
  const [milestoneOpen, setMilestoneOpen] = useState(false)
  const rewardsRules = useRef<typeof import('../domain/rewards') | null>(null)
  const [rewardsReady, setRewardsReady] = useState(false)
  useEffect(() => {
    let alive = true
    void import('../domain/rewards').then((m) => { if (alive) { rewardsRules.current = m; setRewardsReady(true) } }).catch(() => {})
    return () => { alive = false }
  }, [])
  const celebrating = useStageBusy()
  const closeoutPending = live.challenges.some((c) => c.completedAt && !c.closeoutSeenAt)
  const reflect = useReflect(store, live.reflections)
  const [news, setNews] = useState<{ entry: WhatsNewEntry; open: boolean } | null>(null)
  const rewardBlocked = !!news?.open || closeoutPending || reflect.open || adding || replaying || tourShowing || installOpen || notifyOpen || milestoneOpen || celebrating
  const blockedNow = useRef(false)
  blockedNow.current = rewardBlocked
  /** Opens the ceremony when a badge is pending and nothing else is up. Returns true when one is open now (so a prompt can yield). */
  const maybeCelebrate = useCallback((): boolean => {
    const rules = rewardsRules.current
    if (!rules) return false
    if (ceremonyOpen.current || levelUpOpen.current) return true
    const d = store.getSnapshot().data
    const pending = rules.pendingRewards(d, toKey(new Date()))
    const plan = rules.ceremonyPlan(pending, d.settings.reward)
    if (plan.silent.length) void store.markRewardsSeen({ badges: plan.silent })
    if (plan.show.length) {
      if (blockedNow.current) return false
      ceremonyOpen.current = true
      void store.markRewardsSeen({ badges: plan.show })
      setCeremony({ plan, open: true })
      return true
    }
    // A new level gets a full screen, after any badge sheet has gone. Quiet just records it as seen.
    if (pending.level !== null) {
      if (d.settings.reward === 'quiet') { void store.markRewardsSeen({ level: pending.level }); return false }
      if (blockedNow.current) return false
      levelUpOpen.current = true
      void store.markRewardsSeen({ level: pending.level })
      setLevelUp({ to: pending.level })
      return true
    }
    return false
  }, [store])
  const [help, setHelp] = useState(false)
  useEffect(() => {
    const show = () => setHelp(true)
    window.addEventListener(OPEN_HELP, show)
    return () => window.removeEventListener(OPEN_HELP, show)
  }, [])
  const [showing, setShowing] = useState<string | null>(null)
  const stopShowing = useCallback(() => setShowing(null), [])
  /** People from before this tour are asked once. */
  const [offer, setOffer] = useState(() => { try { return !localStorage.getItem(OFFER_KEY) && !tourActive() } catch { return false } })
  const answerOffer = (yes: boolean) => { try { localStorage.setItem(OFFER_KEY, '1') } catch { /* storage unavailable */ } setOffer(false); if (yes) replayTour() }
  const [templates, setTemplates] = useState(false)
  const replayTour = () => { startTour({ replay: true }); setTab('today'); setTourRun((n) => n + 1); setTourOn(true); setTab('today') }
  useEffect(() => {
    const show = () => setTab('leagues')
    window.addEventListener(OPEN_LEAGUES, show)
    return () => window.removeEventListener(OPEN_LEAGUES, show)
  }, [])
  // A waiting invite opens once setup and the splash are behind us.
  useEffect(() => { if (onboarded && revealed && signInConfigured() && readInvite()) setTab('leagues') }, [onboarded, revealed])
  // Someone new has nothing to catch up on.
  useEffect(() => { if (!onboarded) markNewsSeen() }, [onboarded])
  // League scores follow the device's data, a few seconds after it settles.
  useEffect(() => {
    if (!signInConfigured() || !navigator.onLine) return
    let signedIn = false
    try { signedIn = !!localStorage.getItem('telos.account') } catch { /* storage unavailable */ }
    if (!signedIn) return
    const t = setTimeout(() => { void import('../lib/leagueSync').then((m) => m.sendScores(live)).catch(() => {}) }, tab === 'leagues' ? 200 : 5000)
    return () => clearTimeout(t)
  }, [live, todayKey, tab])
  // What's new: on Today, after the splash, only when nothing else is on screen. It takes the session's one prompt.
  const newsBlocked = !revealed || !rewardsReady || !onboarded || tab !== 'today' || !!news || rewardBlocked || asking || pickingFaith || tourOn || !!ceremony?.open || !!levelUp
  useEffect(() => {
    if (newsBlocked) return
    const t = setTimeout(() => {
      const entry = pendingNews()
      // A waiting badge or level goes first.
      if (!entry || maybeCelebrate() || document.querySelector('[aria-modal="true"]') || !claimSessionPrompt()) return
      markNewsSeen()
      setNews({ entry, open: true })
    }, 900)
    return () => clearTimeout(t)
  }, [newsBlocked])
  const closeNews = useCallback(() => setNews((n) => (n ? { ...n, open: false } : n)), [])
  // The sheet's Back entry has to be gone before the You tab adds its own.
  const seeAllNews = () => {
    window.addEventListener('popstate', () => setTimeout(() => { setYouTarget('whatsnew'); setTab('you') }), { once: true })
    closeNews()
  }
  const closeLevelUp = useCallback(() => { levelUpOpen.current = false; setLevelUp(null) }, [])
  const closeCeremony = useCallback(() => { ceremonyOpen.current = false; setCeremony((c) => (c ? { ...c, open: false } : c)) }, [])
  // After taps settle (the check is the heavy one on a big account): on open, after any change to what earns a badge, and when a blocker clears.
  useEffect(() => {
    if (!rewardsReady) return
    const t = setTimeout(() => { maybeCelebrate() }, 1500)
    return () => clearTimeout(t)
  }, [rewardsReady, live.logs, live.challenges, live.seasons, todayKey, rewardBlocked, ceremony?.open, levelUp, maybeCelebrate])

  const offerPrompt = useCallback(() => {
    if (maybeCelebrate()) return
    const closeoutOpen = live.challenges.some((c) => c.completedAt && !c.closeoutSeenAt)
    const choice = choosePrompt({
      mode: installMode(), dismissed: installDismissed(), sessionBusy: !sessionPromptFree(), blocked: closeoutOpen || adding || replaying || tourShowing,
      standalone: isStandalone(), notify: currentNotifyInput(live.settings.remindersOn),
    })
    if (!choice || !claimSessionPrompt()) return
    if (choice === 'install') setInstallOpen(true)
    else { markNotifyAsked(); setNotifyOpen(true) }
  }, [live.challenges, live.settings.remindersOn, adding, replaying, tourShowing, maybeCelebrate])

  // Fetch the other tabs once the first screen has settled, so switching stays instant.
  useEffect(() => {
    const t = setTimeout(() => { void HabitsScreen.preload().catch(() => {}); void ProgressScreen.preload().catch(() => {}); void YouScreen.preload().catch(() => {}) }, 600)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (!askSetup || onboarded) return
    const installed = isNative() || !!window.matchMedia?.('(display-mode: standalone)').matches
    if (wantsWelcome(window.location, installed)) window.location.replace('/welcome.html')
  }, [askSetup, onboarded])

  // Switching Christian mode on later offers the habit list once.
  const wasChristian = useRef(settings.christian)
  useEffect(() => {
    if (askSetup && wasChristian.current === false && settings.christian && !live.habits.some((h) => h.ritual)) setPickingFaith(true)
    wasChristian.current = settings.christian
  }, [askSetup, settings.christian, live.habits])

  const closeAdd = useCallback(() => { setAdding(false); setEditing(null); setTemporarySeasonId('') }, [])
  const openAdd = useCallback(() => { setEditing(null); setTemporarySeasonId(''); setHasOpenedAdd(true); setAdding(true) }, [])
  const edit = useCallback((id: string) => { setEditing(id); setTemporarySeasonId(''); setHasOpenedAdd(true); setAdding(true) }, [])
  const createTemporary = useCallback((seasonId: string) => { setEditing(null); setTemporarySeasonId(seasonId); setHasOpenedAdd(true); setAdding(true) }, [])

  // Home Screen shortcuts ("Add habit", "Complete next") arrive as /?add=1 or /?next=1. Only after setup.
  useEffect(() => {
    if (onboarded) runLaunchShortcut({ store, toast, openAdd })
  }, [onboarded, store, toast, openAdd])

  // First run: setup replaces the whole app until it is finished or skipped.
  if (!onboarded) return <Suspense fallback={<div className="fixed inset-0 z-[60] bg-[var(--bg)]" />}><OnboardingFlow store={store} mode="first" revealed={revealed} /></Suspense>

  return (
    <>
      <AppBackground ctx={bgCtx} />
      <m.div id="scroller" initial={cameFromSetup.current ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
      <div id="page" className="mx-auto max-w-[480px] px-5">
        <OfflinePill />
        <UpdateBanner onRefresh={applyUpdate} />
        <InnerScreens.Provider value={enterInner}>
        {TAB_ORDER.filter((id) => tabs.kept.includes(id)).map((id) => (
          <Activity key={`${id}-${tabs.gen[id] ?? 0}`} mode={id === tab ? 'visible' : 'hidden'}>
            <div className="tab-in">
              {id === 'today' && <TodayScreen onOpenPaused={() => { setPausedFirst(true); setTab('habits') }} store={store} goTo={setTab} onCreate={openAdd} onEdit={edit} showTestTools={import.meta.env.DEV} onTestTools={() => setTestToolsOpen(true)} onOpenChallenge={openChallenge} onCompletion={offerPrompt} completionDelayMs={INSTALL_OFFER_DELAY_MS} />}
              {id === 'habits' && <HabitsScreen onTemplates={() => setTemplates(true)} startOnPaused={pausedFirst} onOpenedPaused={() => setPausedFirst(false)} onSegment={setHabitsView} store={store} onCreate={openAdd} onEdit={(habit) => edit(habit.id)} onCreateTemporary={createTemporary} onSubpage={setHabitsSub} resetSignal={habitsReset} openHabitId={habitToOpen} onOpenedHabit={() => setHabitToOpen(null)} startOnArchived={archivedFirst} onOpenedArchived={() => setArchivedFirst(false)} startOnSeasons={seasonsFirst} onOpenedSeasons={() => setSeasonsFirst(false)} onCelebrating={setMilestoneOpen} />}
              {id === 'progress' && <ProgressScreen goTo={setTab} progress={progress} todayLabel={todayLabel} data={live} today={todayKey} onOpenHabit={(id) => { setHabitToOpen(id); setTab('habits') }} store={store} openChallengeId={challengeToOpen} onOpenedChallenge={() => setChallengeToOpen(null)} />}
              {id === 'leagues' && <Suspense fallback={null}><LeaguesScreen /></Suspense>}
              {id === 'you' && <YouScreen openAccount={openAccount} onOpenedAccount={() => setOpenAccount(false)} store={store} progress={progress} onOpenSeasons={() => { setSeasonsFirst(true); setTab('habits') }} onOpenArchived={() => { setArchivedFirst(true); setTab('habits') }} onReplaySetup={() => setReplaying(true)} onReplayTour={replayTour} />}
            </div>
          </Activity>
        ))}
        </InnerScreens.Provider>
      </div>
      </m.div>
      {!inner && <Nav leagues={signInConfigured() && settings.reward !== 'quiet'} active={tab} onChange={(t) => { if (t === 'habits' && tab === 'habits') setHabitsReset((n) => n + 1); else setTab(t) }} />}
      <ChallengeCloseout data={live} store={store} today={todayKey} onView={openChallenge} onReflect={(c) => reflect.ask(c.completedAt!, CHALLENGE_PROMPT_ID)} />
      {reflect.sheet}
      <InstallPrompt open={installOpen} onClose={() => setInstallOpen(false)} reward={settings.reward} haptics={settings.haptics} store={store} />
      {askSetup && !asking && !tourOn && <UpdateNotice />}
      {news && <Suspense fallback={null}><WhatsNewSheet entry={news.entry} open={news.open} onClose={closeNews} onSeeAll={seeAllNews} /></Suspense>}
      <NotifyAsk open={notifyOpen} onClose={() => setNotifyOpen(false)} store={store} />
      {levelUp && settings.reward !== 'quiet' && <Suspense fallback={null}><Moment testId="level-up" kind="level" level="full" particles={settings.reward === 'full' ? 12 : 8} sound={settings.reward === 'full' && settings.sound}
        words={{ medal: String(levelUp.to), headline: `Level ${levelUp.to}`, sub: 'Every completed habit counts.' }} userName={settings.name.trim() || undefined} onClose={closeLevelUp} /></Suspense>}
      {settings.reward !== 'quiet' && <Suspense fallback={null}><QuoteMomentHost data={live} today={todayKey} perfect={todayView.total > 0 && todayView.done >= todayView.total} blocked={rewardBlocked || !!ceremony?.open || !!levelUp} rewardFirst={maybeCelebrate} ready={rewardsReady} /></Suspense>}
      {ceremony && settings.reward !== 'quiet' && <Suspense fallback={null}><BadgeCeremony open={ceremony.open} plan={ceremony.plan} reward={settings.reward} haptics={settings.haptics} sound={settings.sound} userName={settings.name.trim() || undefined} onClose={closeCeremony} onSeeAll={() => { closeCeremony(); setTab('progress') }} /></Suspense>}
      {(asking || pickingFaith) && <Suspense fallback={asking ? <div className="fixed inset-0 z-[70] bg-[var(--bg)]" /> : null}><SetupQuestions store={store} onlyHabits={!asking} onDone={() => setPickingFaith(false)} /></Suspense>}
      {!asking && <Suspense fallback={null}><Tour key={tourRun} screen={tab} blocked={replaying || help} onVisible={setTourShowing} onEnd={() => { setTourOn(tourActive()); setOffer(false); setTourShowing(false); try { localStorage.setItem(OFFER_KEY, '1') } catch { /* storage unavailable */ } }} /></Suspense>}
      {templates && <Suspense fallback={null}><TemplatesScreen store={store} today={todayKey} onClose={() => setTemplates(false)} /></Suspense>}
      {showing && <Suspense fallback={null}><Spotlight anchor={showing} label="Here it is" onEscape={stopShowing}><button type="button" className="btn btn-primary mt-3 min-h-12 w-full" onClick={stopShowing}>Got it</button></Spotlight></Suspense>}
      {offer && onboarded && !tourOn && !replaying && !help && tab === 'today' && <div role="region" aria-label="New tour" className="fixed inset-x-4 bottom-[calc(var(--bottom-space)+92px)] z-30 mx-auto max-w-[420px] rounded-[18px] bg-surface p-4 shadow-[var(--shadow-float)]">
        <p className="font-semibold">A new, quicker tour</p><p className="text-sm text-muted">See what’s where in under a minute.</p>
        <div className="mt-2 flex gap-2"><button type="button" className="btn btn-primary min-h-12 flex-1" onClick={() => answerOffer(true)}>Start tour</button><button type="button" className="btn btn-secondary min-h-12 flex-1" onClick={() => answerOffer(false)}>Not now</button></div>
      </div>}
      {choosing && tab === 'today' && <AddMenu side={settings.addSide} onClose={() => setChoosing(false)}
        onHabit={() => { setChoosing(false); openAdd() }} onTask={() => { setChoosing(false); window.dispatchEvent(new Event('telos:new-task')) }} />}
      <Fab hidden={inner || dir === 'down' || tab === 'progress' || tab === 'leagues' || tab === 'you' || (tab === 'habits' && habitsSub)} open={adding || choosing} side={settings.addSide} label={tab === 'today' ? 'Add' : 'Add habit'} onClick={() => {
        if (adding) closeAdd()
        else if (choosing) setChoosing(false)
        // A task can only be added where the tasks card is; the tour expects + to open a habit.
        else if (tab === 'today' && !tourShowing && document.querySelector('[data-testid="plan-card"]')) setChoosing(true)
        else openAdd()
      }} />
      {import.meta.env.DEV && <Sheet open={testToolsOpen} onClose={() => setTestToolsOpen(false)} title="Test data" footer={<button type="button" onClick={() => setTestToolsOpen(false)} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Close</button>}><TestTools store={store} onDone={() => setTestToolsOpen(false)} /></Sheet>}
      {help && <Suspense fallback={null}><HelpScreen store={store} leagues={signInConfigured() && settings.reward !== 'quiet'} faith={settings.christian === true} onClose={() => setHelp(false)}
        onTour={() => { setHelp(false); replayTour() }} onShow={(t, anchor) => { setHelp(false); setTab(t); setShowing(anchor) }} onGo={(t) => { setHelp(false); if (t.page) setYouTarget(t.page); setTab(t.tab) }} /></Suspense>}
      {replaying && <Suspense fallback={null}><OnboardingFlow store={store} mode="replay" onClose={() => setReplaying(false)} /></Suspense>}
      {hasOpenedAdd && <Suspense fallback={null}><AddHabitSheet open={adding} onClose={closeAdd} store={store} habit={editing ? live.habits.find((h) => h.id === editing) ?? null : null} onViewHabits={() => setTab('habits')} initialSeasonId={temporarySeasonId} /></Suspense>}
    </>
  )
}

export function AppShell({ askSetup = false }: { askSetup?: boolean }) {
  const { state, retry } = useBoot()
  const [minDone, setMinDone] = useState(false)
  useEffect(() => { const t = setTimeout(() => setMinDone(true), SPLASH_MIN_MS); return () => clearTimeout(t) }, [])
  const ready = state.status !== 'loading' && minDone
  const onboarded = state.status === 'ready' && isOnboarded(state.data)
  useEffect(() => { if (onboarded) try { localStorage.setItem('telos.returning', '1') } catch { /* storage unavailable */ } }, [onboarded])
  // Start fetching the quote bank during the splash, so Today's quote is there when Today first draws.
  useEffect(() => { void import('./today/QuoteLine').then((m) => m.preloadQuote()) }, [])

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
      {state.status === 'ready' && <Ready db={state.db} data={state.data} timer={state.timer} revealed={ready} askSetup={askSetup} />}
      <Splash visible={!ready} />
    </ToastProvider>
  )
}
