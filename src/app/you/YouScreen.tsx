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

/** Until a batch builds the real page, a pushed page says so plainly. Replace one id at a time. */
function Placeholder({ onBack }: { onBack: () => void }) {
  return <EmptyState title="Coming in the next batch" body="This page is being built. Nothing is lost in the meantime." action="Back to You" onAction={onBack} />
}

export function YouScreen({ store, progress }: { store: Store; progress?: HeaderProgress }) {
  const { data } = useStore(store)
  const reduced = useReducedMotion()
  const [page, setPage] = useState<YouPageId | null>(null)
  const today = toKey(new Date())
  // A pushed page starts at the top, and the hub comes back where it was.
  useEffect(() => { (document.getElementById('scroller') as HTMLElement | null)?.scrollTo?.(0, 0) }, [page])

  if (page) {
    const back = () => setPage(null)
    return <Screen id="you"><PushPage key={page} title={PAGE_TITLES[page]} onBack={back}><Placeholder onBack={back} /></PushPage></Screen>
  }

  const row = (id: YouPageId) => <SettingsRow key={id} label={PAGE_TITLES[id]} value={rowValue(id, data, today)} onClick={() => setPage(id)} />
  return (
    <Screen id="you">
      <m.div initial={reduced ? { opacity: 0 } : { opacity: 0, x: '-20%' }} animate={{ opacity: 1, x: 0 }} transition={{ duration: reduced ? duration.feedback : 0.35, ease: ease.out }}>
        <ScreenHeader title="You" subline={data.settings.name || 'Your space'} progress={progress} />
        <SettingsGroup title="Experience">{(['appearance', 'reward', 'weekstart', 'haptics', 'addside'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="Reminders">{row('reminders')}</SettingsGroup>
        <SettingsGroup title="Data">{(['backup', 'restore', 'csv', 'archived', 'storage'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="Seasons and Pause">{(['seasons', 'pause'] as const).map(row)}</SettingsGroup>
        <SettingsGroup title="About">{(['how', 'whatsnew'] as const).map(row)}</SettingsGroup>
        <div className="mt-12"><SettingsGroup><SettingsRow label={PAGE_TITLES.erase} danger onClick={() => setPage('erase')} /></SettingsGroup></div>
      </m.div>
    </Screen>
  )
}
