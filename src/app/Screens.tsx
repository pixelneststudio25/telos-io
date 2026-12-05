import { m, useReducedMotion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { duration, ease } from '../motion/tokens'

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
