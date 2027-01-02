import { Icon } from '../icons'
import { useLayoutEffect, useRef } from 'react'
import { openHelp } from '../lib/help'
import { m, useReducedMotion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { ProfileDrawer, type DrawerProps } from './ProfileDrawer'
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

/** "Three to go", "12 to go" or "All done". null when there is nothing scheduled today. */
export function toGoText(remaining: number, total: number): string | null {
  if (total === 0) return null
  if (remaining === 0) return 'All done'
  return `${remaining} to go`
}
export const greetingWord = (h: number) => (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening')

/** Greeting row: one muted line on the left, and the person's picture on the right, which opens the side panel. */
const unseenHelp = () => { try { return !localStorage.getItem('telos.helpSeen') } catch { return false } }

export function Greeting({ name, remaining, total, hour, ...drawer }: { remaining: number; total: number; hour: number } & DrawerProps) {
  const [open, setOpen] = useState(false)
  const first = name.trim().split(/\s+/)[0] ?? ''
  const hello = first ? `${greetingWord(hour)}, ${first}` : greetingWord(hour)
  const toGo = toGoText(remaining, total)
  const line = useRef<HTMLParagraphElement>(null)
  // "N to go" stays only while the whole line fits.
  useLayoutEffect(() => {
    const p = line.current
    if (!p) return
    const fit = () => {
      const extra = p.querySelector('span')
      if (!extra) return
      extra.hidden = false
      extra.hidden = p.scrollWidth > p.clientWidth
    }
    fit()
    void document.fonts?.ready.then(fit)
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  })
  return (
    <div className="flex items-center justify-between pt-3">
      <p ref={line} className="on-photo min-w-0 flex-1 truncate text-sm text-muted">{hello}{toGo && <span> · {toGo}</span>}</p>
      <button type="button" data-tour="search" onClick={() => { try { localStorage.setItem('telos.helpSeen', '1') } catch { /* storage unavailable */ } openHelp() }} aria-label="Help" className="on-photo relative mr-3 grid size-11 shrink-0 place-items-center rounded-full border border-[color-mix(in_srgb,var(--ink)_18%,transparent)] bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] backdrop-blur-md transition-transform duration-200 hover:scale-105 active:scale-95 motion-reduce:transform-none"><Icon name="search" size={20} />{unseenHelp() && <span aria-hidden="true" className="absolute right-0.5 top-0.5 size-2.5 rounded-full bg-gold" />}</button>
      <button type="button" data-tour="theme" onClick={() => setOpen(true)} aria-label="Menu" aria-haspopup="dialog" aria-expanded={open}
        className="grid size-12 shrink-0 place-items-center rounded-full">
        {drawer.photo
          ? <img src={drawer.photo} alt="" className="size-10 rounded-full" />
          : <span className="grid size-10 place-items-center rounded-full bg-ink text-base font-medium text-on-ink">{(first[0] ?? 'T').toUpperCase()}</span>}
      </button>
      <ProfileDrawer open={open} onClose={() => setOpen(false)} name={name.trim()} {...drawer} />
    </div>
  )
}
