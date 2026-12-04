import { m, useReducedMotion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { EmptyState } from '../components/EmptyState'
import { HabitsSkeleton, ProgressSkeleton } from '../components/Skeleton'
import { ScreenTitle } from '../components/ScreenTitle'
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
    <div className="flex items-center gap-3 pt-4">
      <button onClick={onAvatar} aria-label="Open You" className="grid size-10 place-items-center rounded-full bg-ink font-medium text-on-ink">{(name[0] ?? 'T').toUpperCase()}</button>
      {words && <p className="text-sm text-muted">{name ? `${hello}, ${name}` : hello}</p>}
    </div>
  )
}

export function HabitsScreen({ onCreate, count }: { onCreate: () => void; count: number }) {
  return (
    <Screen id="habits">
      {forceSkeleton() ? <HabitsSkeleton /> : (
        <>
          <ScreenTitle title="Habits" />
          {count > 0
            ? <p className="mt-6 rounded-card bg-tint p-5 text-muted">You have {count} {count === 1 ? 'habit' : 'habits'}. The full Habits list, detail pages and Seasons arrive in Pass 5.</p>
            : <EmptyState title="Your habits live here" body="Create one and it will be grouped by time of day." action="Create habit" onAction={onCreate} />}
        </>
      )}
    </Screen>
  )
}

export function ProgressScreen({ goTo }: { goTo: (t: TabId) => void }) {
  return (
    <Screen id="progress">
      {forceSkeleton() ? <ProgressSkeleton /> : (
        <>
          <ScreenTitle title="Progress" />
          <EmptyState title="Progress starts with day one" body="Complete a habit and your first week builds here." action="Go to Today" onAction={() => goTo('today')} />
        </>
      )}
    </Screen>
  )
}

export function YouScreen({ goTo }: { goTo: (t: TabId) => void }) {
  return (
    <Screen id="you">
      <ScreenTitle title="You" />
      <EmptyState title="Your settings live here" body="Appearance, reminders and backups arrive in a later pass." action="Back to Today" onAction={() => goTo('today')} />
    </Screen>
  )
}
