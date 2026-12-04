import { m, useReducedMotion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { EmptyState } from '../components/EmptyState'
import { ProgressSkeleton } from '../components/Skeleton'
import { ScreenHeader, type HeaderProgress } from '../components/ScreenHeader'
import { duration, ease } from '../motion/tokens'
import type { TabId } from '../components/Nav'

/** Tab content fades in and rises 8 px. Tabs are peers with no order, so nothing slides sideways. */
export function Screen({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <m.main key={id} initial={{ opacity: 0, y: reduced ? 0 : 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.move, ease: ease.out }} className="pb-[calc(var(--bottom-space)+96px)]">
      {children}
    </m.main>
  )
}

export const forceSkeleton = () => typeof location !== 'undefined' && new URLSearchParams(location.search).has('skeleton')

const GREETED = 'telos.greetedOn'
/** The avatar is always there. The greeting words show once a day. */
export function Greeting({ name, onAvatar }: { name: string; onAvatar: () => void }) {
  const h = new Date().getHours()
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  const [words] = useState(() => { try { return localStorage.getItem(GREETED) !== new Date().toDateString() } catch { return true } })
  useEffect(() => { try { localStorage.setItem(GREETED, new Date().toDateString()) } catch { /* private mode */ } }, [])
  return (
    <div className="flex items-center gap-2.5">
      <button onClick={onAvatar} aria-label="Open You" className="grid size-8 place-items-center rounded-full bg-ink text-sm font-medium text-on-ink">{(name[0] ?? 'T').toUpperCase()}</button>
      {words && <p className="text-sm text-muted">{name ? `${hello}, ${name}` : hello}</p>}
    </div>
  )
}

export function ProgressScreen({ goTo, progress, todayLabel }: { goTo: (t: TabId) => void; progress?: HeaderProgress; todayLabel?: string }) {
  return (
    <Screen id="progress">
      {forceSkeleton() ? <ProgressSkeleton /> : (
        <>
          <ScreenHeader title="Progress" subline={todayLabel ?? 'Your weeks, at a glance'} progress={progress} />
          <EmptyState title="Progress starts with day one" body="Complete a habit and your first week builds here." action="Go to Today" onAction={() => goTo('today')} />
        </>
      )}
    </Screen>
  )
}

export function YouScreen({ goTo, name, progress }: { goTo: (t: TabId) => void; name?: string; progress?: HeaderProgress }) {
  return (
    <Screen id="you">
      <ScreenHeader title="You" subline={name || 'Your space'} progress={progress} />
      <EmptyState title="Your settings live here" body="Appearance, reminders and backups arrive in a later pass." action="Back to Today" onAction={() => goTo('today')} />
    </Screen>
  )
}
