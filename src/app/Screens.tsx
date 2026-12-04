import { m, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { EmptyState } from '../components/EmptyState'
import { HabitsSkeleton, ProgressSkeleton, TodaySkeleton } from '../components/Skeleton'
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

const forceSkeleton = () => typeof location !== 'undefined' && new URLSearchParams(location.search).has('skeleton')

function Greeting({ name, onAvatar }: { name: string; onAvatar: () => void }) {
  const h = new Date().getHours()
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  return (
    <div className="flex items-center gap-3 pt-4">
      <button onClick={onAvatar} aria-label="Open You" className="grid size-10 place-items-center rounded-full bg-ink font-medium text-on-ink">{(name[0] ?? 'T').toUpperCase()}</button>
      <p className="text-sm text-muted">{name ? `${hello}, ${name}` : hello}</p>
    </div>
  )
}

export function TodayScreen({ name, goTo, onCreate }: { name: string; goTo: (t: TabId) => void; onCreate: () => void }) {
  const d = new Date()
  return (
    <Screen id="today">
      <Greeting name={name} onAvatar={() => goTo('you')} />
      {forceSkeleton() ? <TodaySkeleton /> : (
        <>
          <ScreenTitle title={d.toLocaleDateString('en-US', { weekday: 'long' })} caption={d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })} />
          <EmptyState title="Start with one habit" body="Habits you add appear here, grouped by time of day." action="Create habit" onAction={onCreate} />
        </>
      )}
    </Screen>
  )
}

export function HabitsScreen({ onCreate }: { onCreate: () => void }) {
  return (
    <Screen id="habits">
      {forceSkeleton() ? <HabitsSkeleton /> : (
        <>
          <ScreenTitle title="Habits" />
          <EmptyState title="Your habits live here" body="Create one and it will be grouped by time of day." action="Create habit" onAction={onCreate} />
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
