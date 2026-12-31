import { takeYouTarget } from '../../lib/youTarget'
import { useEffect, useState } from 'react'
import { EmptyState } from '../../components/EmptyState'
import { PushPage } from '../../components/PushPage'
import { ScreenHeader, type HeaderProgress } from '../../components/ScreenHeader'
import { SettingsGroup, SettingsRow } from '../../components/settings'
import { toKey } from '../../domain/dates'
import { useStore, type Store } from '../../state/store'
import { Screen } from '../Screens'
import { PAGE_TITLES, ROW_INFO, rowValue, type YouPageId } from './pages'
import { Icon } from '../../icons'
import { displayLevel } from '../../domain/level'
import { currentStreak } from '../../domain/streak'
import { habitContext } from '../../domain/habitMetrics'
import { AddSidePage, AppearancePage, BackgroundsPage, HapticsPage, RewardPage, SoundPage, WeekStartPage } from './ExperiencePages'
import { HowPage, WhatsNewPage } from './AboutPages'
import { BackupPage, CsvPage, ErasePage, FreshStartPage, RestorePage, StoragePage } from './DataPages'
import { backupNudge } from './dataActions'
import { PausePage } from './PausePage'
import { NamePage } from './NamePage'
import { AccountPage } from './AccountPage'
import { openLeagues } from '../../lib/invite'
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

export function YouScreen({ store, progress, onOpenSeasons, onOpenArchived, onReplaySetup, onReplayTour, openAccount, onOpenedAccount }: { openAccount?: boolean; onOpenedAccount?: () => void; store: Store; progress?: HeaderProgress; onOpenSeasons?: () => void; onOpenArchived?: () => void; onReplaySetup?: () => void; onReplayTour?: () => void }) {
  const { data } = useStore(store)
  const [page, setPage] = useState<YouPageId | null>(() => takeYouTarget() ?? (openAccount ? 'account' : null))
  useEffect(() => { if (openAccount) onOpenedAccount?.() }, []) // eslint-disable-line react-hooks/exhaustive-deps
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
        case 'account': return <AccountPage store={store} phoneData={() => store.getSnapshot().data} />
        case 'name': return <NamePage store={store} name={s.name} />
        case 'reflections': return <ReflectionsPage store={store} data={data} today={today} />
        case 'appearance': return <AppearancePage store={store} theme={s.theme} faithQuotes={!!s.faithQuotes} />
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
    ? <SettingsRow icon="download" label={PAGE_TITLES.install} value="Installed" />
    : <SettingsRow icon="download" hint="Put Telos on your home screen" label={PAGE_TITLES.install} onClick={() => { if (installMode === 'prompt') void promptInstall(); else setPage('install') }} />
  const archivedCount = data.habits.filter((h) => !!h.archivedAt).length
  const row = (id: YouPageId) => <SettingsRow key={id} icon={ROW_INFO[id].icon} hint={ROW_INFO[id].hint} tourId={id === 'reminders' ? 'reminders' : undefined} label={PAGE_TITLES[id]}
    value={id === 'backgrounds' ? (backgroundsOn ? 'On' : 'Off') : id === 'archived' && !archivedCount ? 'None yet' : rowValue(id, data, today)}
    onClick={id === 'archived' && !archivedCount ? undefined : () => (id === 'archived' && onOpenArchived ? onOpenArchived() : setPage(id))} />
  const level = displayLevel(data)
  const ctx = habitContext(data)
  // Weekly habits count weeks, so only daily streaks compete for the headline number.
  const best = Math.max(0, ...data.habits.filter((h) => !h.archivedAt && h.trackStreak && !h.weeklyTarget).map((h) => currentStreak(h, ctx, today, data.settings.weekStart)))
  const name = data.settings.name.trim()
  return (
    <Screen id="you">
      <div>
        <ScreenHeader title="You" subline={data.settings.name || 'Your space'} progress={progress} />
        <button type="button" data-testid="profile-card" onClick={() => setPage('name')} className="card card-tappable mt-5 flex w-full items-center gap-4 text-left">
          {account?.photo
            ? <img src={account.photo} alt="" className="size-14 shrink-0 rounded-full" />
            : <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-ink text-2xl font-medium text-on-ink">{(name[0] ?? 'T').toUpperCase()}</span>}
          <span className="min-w-0 flex-1">
            <span className="serif block truncate text-[22px] leading-7">{name || 'Climber'}</span>
            <span className="block text-[13px] text-muted">{level > 0 ? `Level ${level}` : 'Just starting out'}{best > 0 && ` · ${best}-day streak`}</span>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
        {nudge.due && (
          <section data-testid="backup-nudge" className="mt-4 rounded-card bg-surface p-4">
            <p className="font-semibold">{nudge.days === null ? 'You haven’t backed up yet' : `Your last backup was ${nudge.days} days ago`}</p>
            <p className="mt-1 text-sm leading-5 text-muted">{account ? 'Your account syncs your habits. A backup file is an extra safety net.' : 'Your habits are saved on this phone. A backup file keeps them safe.'}</p>
            <button type="button" onClick={() => setPage('backup')} className="mt-2 min-h-12 rounded-full bg-tint px-5 text-sm font-semibold">Back up today</button>
          </section>
        )}
        {askName && !data.settings.name.trim() && (
          <section data-testid="name-prompt" className="mt-6 rounded-card bg-surface p-5">
            <p className="font-semibold">{C.namePrompt.title}</p>
            <p className="mt-1 text-sm leading-5 text-muted">{C.namePrompt.body}</p>
            <button type="button" onClick={() => setPage('name')} className="mt-3 h-12 w-full btn btn-primary">{C.namePrompt.action}</button>
          </section>
        )}
        <InstallCard />
        <SettingsGroup title={signInConfigured() ? 'Account' : 'Profile'}>{row('name')}{signInConfigured() && <SettingsRow icon="cloud" hint="Keep your devices in step" label={PAGE_TITLES.account} value={account ? 'Signed in' : 'Sign in'} onClick={() => setPage('account')} />}{signInConfigured() && store.getSnapshot().data.settings.reward !== 'quiet' && <SettingsRow icon="star" hint="Compete with friends" label="Friend leagues" onClick={openLeagues} />}{row('reflections')}</SettingsGroup>
        <SettingsGroup title="Reminders">{row('reminders')}</SettingsGroup>
        <SettingsGroup title="Look and feel">{(['appearance', 'backgrounds', 'reward', 'sound', 'haptics', 'weekstart', 'addside'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="Your data">{(['backup', 'restore', 'csv', 'archived', 'storage', 'freshstart'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="Seasons and Pause">{(['seasons', 'pause'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="Help">{row('how')}{row('whatsnew')}{onReplayTour && <SettingsRow icon="compass" hint="A quick walk around the app" label="Replay tour" onClick={onReplayTour} />}{onReplaySetup && <SettingsRow icon="play" hint="Go through the first steps again" label="Replay setup" onClick={onReplaySetup} />}{installRow}<SettingsRow icon="info" label="Version" value={APP_VERSION} /></SettingsGroup>
        <div className="mt-12"><SettingsGroup><SettingsRow icon="close" hint="Removes everything on this phone" label={PAGE_TITLES.erase} danger onClick={() => setPage('erase')} /></SettingsGroup></div>
      </div>
    </Screen>
  )
}
