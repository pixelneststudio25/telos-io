import { m, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { EmptyState } from '../../components/EmptyState'
import { PushPage } from '../../components/PushPage'
import { ScreenHeader, type HeaderProgress } from '../../components/ScreenHeader'
import { SettingsGroup, SettingsRow } from '../../components/settings'
import { toKey } from '../../domain/dates'
import { duration, ease } from '../../motion/tokens'
import { useStore, type Store } from '../../state/store'
import { Screen } from '../Screens'
import { PAGE_TITLES, rowValue, type YouPageId } from './pages'
import { AddSidePage, AppearancePage, BackgroundsPage, HapticsPage, RewardPage, SoundPage, WeekStartPage } from './ExperiencePages'
import { HowPage, WhatsNewPage } from './AboutPages'
import { BackupPage, CsvPage, ErasePage, FreshStartPage, RestorePage, StoragePage } from './DataPages'
import { backupNudge } from './dataActions'
import { PausePage } from './PausePage'
import { NamePage } from './NamePage'
import { AccountPage } from './AccountPage'
import { signInConfigured, useAccount } from '../../lib/account'
import { ReflectionsPage } from './ReflectionsPage'
import { RemindersPage } from './RemindersPage'
import { useBackLayer } from '../../lib/backstack'
import { markNamePromptSeen, shouldShowNamePrompt } from '../../lib/firstRun'
import { ONBOARDING_COPY as C } from '../onboarding/copy'
import { SeasonsPage } from './SeasonsPage'
import { InstallCard } from './InstallCard'
import { InstallPage } from './InstallPage'
import { useBackgrounds } from '../../lib/backgroundPref'
import { promptInstall, useInstallMode } from '../../lib/install'
import { APP_VERSION } from '../../lib/version'

/** Until a batch builds the real page, a pushed page says so plainly. Replace one id at a time. */
function Placeholder({ onBack }: { onBack: () => void }) {
  return <EmptyState title="Coming in the next batch" body="This page is being built. Nothing is lost in the meantime." action="Back to You" onAction={onBack} />
}

export function YouScreen({ store, progress, onOpenSeasons, onOpenArchived, onReplaySetup, onReplayTour }: { store: Store; progress?: HeaderProgress; onOpenSeasons?: () => void; onOpenArchived?: () => void; onReplaySetup?: () => void; onReplayTour?: () => void }) {
  const { data } = useStore(store)
  const reduced = useReducedMotion()
  const [page, setPage] = useState<YouPageId | null>(null)
  const installMode = useInstallMode()
  const backgroundsOn = useBackgrounds()
  const account = useAccount()
  const today = toKey(new Date())
  // A pushed page starts at the top, and the hub comes back where it was.
  useEffect(() => { (document.getElementById('scroller') as HTMLElement | null)?.scrollTo?.(0, 0) }, [page])

  // The phone's Back button and back gesture close a pushed page, like Progress and Habits.
  useBackLayer(page !== null, () => setPage(null))

  // Someone who skipped their name gets one soft prompt here, shown once and never again.
  const [askName] = useState(() => shouldShowNamePrompt(data.settings.name))
  useEffect(() => { if (askName) markNamePromptSeen() }, [askName])

  if (page) {
    const back = () => setPage(null)
    const s = data.settings
    const body = (() => {
      switch (page) {
        case 'account': return <AccountPage phoneData={() => store.getSnapshot().data} />
        case 'name': return <NamePage store={store} name={s.name} />
        case 'reflections': return <ReflectionsPage store={store} data={data} today={today} />
        case 'appearance': return <AppearancePage store={store} theme={s.theme} />
        case 'reward': return <RewardPage store={store} reward={s.reward} />
        case 'weekstart': return <WeekStartPage store={store} weekStart={s.weekStart} />
        case 'haptics': return <HapticsPage store={store} haptics={s.haptics} />
        case 'install': return <InstallPage />
        case 'backgrounds': return <BackgroundsPage on={backgroundsOn} />
        case 'sound': return <SoundPage store={store} sound={s.sound} />
        case 'addside': return <AddSidePage store={store} addSide={s.addSide} />
        case 'reminders': return <RemindersPage store={store} />
        case 'pause': return <PausePage store={store} pause={s.pause} today={today} />
        case 'seasons': return <SeasonsPage data={data} today={today} onOpen={() => onOpenSeasons?.()} />
        case 'backup': return <BackupPage store={store} data={data} />
        case 'restore': return <RestorePage store={store} today={today} />
        case 'csv': return <CsvPage data={data} />
        case 'storage': return <StoragePage />
        case 'freshstart': return <FreshStartPage store={store} onDone={back} />
        case 'erase': return <ErasePage store={store} data={data} onDone={back} />
        case 'how': return <HowPage />
        case 'whatsnew': return <WhatsNewPage />
        default: return <Placeholder onBack={back} />
      }
    })()
    return <Screen id="you"><PushPage key={page} title={PAGE_TITLES[page]} onBack={back}>{body}</PushPage></Screen>
  }

  const nudge = backupNudge(data)
  // One tap installs when the browser has offered; otherwise the row opens the how-to. Installed shows a plain state.
  const installRow = installMode === 'installed'
    ? <SettingsRow label={PAGE_TITLES.install} value="Installed" />
    : <SettingsRow label={PAGE_TITLES.install} onClick={() => { if (installMode === 'prompt') void promptInstall(); else setPage('install') }} />
  const row = (id: YouPageId) => <SettingsRow key={id} tourId={id === 'reminders' ? 'reminders' : undefined} label={PAGE_TITLES[id]} value={id === 'backgrounds' ? (backgroundsOn ? 'On' : 'Off') : rowValue(id, data, today)} onClick={() => (id === 'archived' && onOpenArchived ? onOpenArchived() : setPage(id))} />
  return (
    <Screen id="you">
      <m.div initial={reduced ? { opacity: 0 } : { opacity: 0, x: '-20%' }} animate={{ opacity: 1, x: 0 }} transition={{ duration: reduced ? duration.feedback : 0.35, ease: ease.out }}>
        <ScreenHeader title="You" subline={data.settings.name || 'Your space'} progress={progress} action={account?.photo ? <img src={account.photo} alt="" className="size-12 rounded-full" /> : undefined} />
        {nudge.due && (
          <section data-testid="backup-nudge" className="mt-6 rounded-card bg-surface p-5">
            <p className="font-semibold">{nudge.days === null ? 'You haven’t backed up yet' : `Your last backup was ${nudge.days} days ago`}</p>
            <p className="mt-1 text-sm leading-5 text-muted">Your habits live only on this phone. One file keeps them safe.</p>
            <button type="button" onClick={() => setPage('backup')} className="mt-3 h-12 w-full rounded-control bg-ink font-semibold text-on-ink">Back up today</button>
          </section>
        )}
        {askName && !data.settings.name.trim() && (
          <section data-testid="name-prompt" className="mt-6 rounded-card bg-surface p-5">
            <p className="font-semibold">{C.namePrompt.title}</p>
            <p className="mt-1 text-sm leading-5 text-muted">{C.namePrompt.body}</p>
            <button type="button" onClick={() => setPage('name')} className="mt-3 h-12 w-full rounded-control bg-ink font-semibold text-on-ink">{C.namePrompt.action}</button>
          </section>
        )}
        <InstallCard />
        <SettingsGroup title="Profile">{row('name')}{signInConfigured() && <SettingsRow label={PAGE_TITLES.account} value={account ? 'Signed in' : 'Sign in'} onClick={() => setPage('account')} />}</SettingsGroup>
        <SettingsGroup title="Reflect">{row('reflections')}</SettingsGroup>
        <SettingsGroup title="Experience">{(['appearance', 'reward', 'weekstart', 'haptics', 'sound', 'backgrounds', 'addside'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="Reminders">{row('reminders')}</SettingsGroup>
        <SettingsGroup title="Data">{(['backup', 'restore', 'csv', 'archived', 'storage', 'freshstart'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="Seasons and Pause">{(['seasons', 'pause'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="About">{installRow}{(['how', 'whatsnew'] as const).map(row)}{onReplaySetup && <SettingsRow label="Replay setup" onClick={onReplaySetup} />}{onReplayTour && <SettingsRow label="Replay tour" onClick={onReplayTour} />}<SettingsRow label="Version" value={APP_VERSION} /></SettingsGroup>
        <div className="mt-12"><SettingsGroup><SettingsRow label={PAGE_TITLES.erase} danger onClick={() => setPage('erase')} /></SettingsGroup></div>
      </m.div>
    </Screen>
  )
}
