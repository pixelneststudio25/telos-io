import { m, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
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

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
/** "Three to go", "12 to go" or "All done". null when there is nothing scheduled today. */
export function toGoText(remaining: number, total: number): string | null {
  if (total === 0) return null
  if (remaining === 0) return 'All done'
  return `${remaining <= 10 ? WORDS[remaining] : remaining} to go`
}
export const greetingWord = (h: number) => (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening')

/**
 * Greeting row: one muted line on the left, a 40px avatar on the right that opens a small menu
 * (theme switch named by its target, and Settings). The menu closes on outside tap, Escape or choosing an item,
 * and is not in the page at all while closed, so it can never cover the date arrows.
 */
export function Greeting({ name, remaining, total, hour, dark, onToggleTheme, onSettings }: {
  name: string; remaining: number; total: number; hour: number; dark: boolean
  onToggleTheme: () => void; onSettings: () => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const avatar = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); avatar.current?.focus() } }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key) }
  }, [open])
  const first = name.trim().split(/\s+/)[0] ?? ''
  const hello = first ? `${greetingWord(hour)}, ${first}` : greetingWord(hour)
  const toGo = toGoText(remaining, total)
  const pick = (fn: () => void) => () => { setOpen(false); fn() }
  const item = 'flex h-10 w-full items-center rounded-xl bg-tint px-3 text-left text-[13px] font-medium'
  return (
    <div ref={root} className="relative flex items-center justify-between pt-3">
      <p className="min-w-0 truncate text-sm text-muted">{hello}{toGo && ` · ${toGo}`}</p>
      <button ref={avatar} type="button" data-tour="theme" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-haspopup="true" aria-expanded={open}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-base font-medium text-on-ink">{(first[0] ?? 'T').toUpperCase()}</button>
      {open && (
        <div role="menu" aria-label="Menu" className="absolute right-0 top-14 z-20 flex w-52 flex-col gap-1.5 rounded-2xl bg-surface p-2.5 shadow-[0_12px_32px_-8px_rgb(15_27_51/0.3)]">
          <button role="menuitem" type="button" autoFocus onClick={pick(onToggleTheme)} className={item}>{dark ? 'Switch to Light' : 'Switch to Dark'}</button>
          <button role="menuitem" type="button" onClick={pick(onSettings)} className={item}>Settings</button>
        </div>
      )}
    </div>
  )
}
