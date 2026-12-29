import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Toggle } from '../components/Toggle'
import { Icon, type IconName } from '../icons'
import { ease } from '../motion/tokens'
import type { Settings } from '../domain/types'
import { pushLayer } from '../lib/backstack'
import type { YouPageId } from './you/pages'

export interface DrawerProps {
  name: string; email?: string; photo?: string; settings: Pick<Settings, 'theme' | 'remindersOn' | 'sound' | 'christian'>
  onChange: (patch: Partial<Settings>) => void
  onReminders: () => void
  /** null opens the You tab itself. */
  onOpen: (page: YouPageId | null) => void
}

const THEMES = [['device', 'System'], ['light', 'Light'], ['dark', 'Dark']] as const
const LINKS: [YouPageId | null, string, IconName][] = [['account', 'Account', 'cloud'], ['backup', 'Back up', 'download'], [null, 'All settings', 'palette'], ['how', 'About Telos', 'info']]

/** The panel that slides in from the right when the picture is tapped. */
export function ProfileDrawer({ open, onClose, ...p }: DrawerProps & { open: boolean; onClose: () => void }) {
  return createPortal(<AnimatePresence>{open && <Panel {...p} onClose={onClose} />}</AnimatePresence>, document.body)
}

function Panel({ name, email, photo, settings, onChange, onReminders, onOpen, onClose }: DrawerProps & { onClose: () => void }) {
  const reduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const release = useRef<() => void>(() => {})
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return }
      if (e.key !== 'Tab') return
      const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('button') ?? [])
      const at = items.indexOf(document.activeElement as HTMLElement)
      e.preventDefault()
      items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
    }
    document.addEventListener('keydown', key)
    release.current = pushLayer(() => close.current())
    return () => { document.removeEventListener('keydown', key); release.current(); previous?.focus?.() }
  }, [])
  // Leaving for another tab: the panel's Back entry has to be gone before the tab adds its own.
  const leave = (then: () => void) => {
    window.addEventListener('popstate', () => setTimeout(then), { once: true })
    release.current()
    release.current = () => {}
    onClose()
  }
  const go = (page: YouPageId | null) => leave(() => onOpen(page))
  const move = { duration: 0.2, ease: ease.out }
  const row = 'flex min-h-14 items-center justify-between gap-3 px-4'

  return (
    <>
      <m.div data-testid="drawer-scrim" onClick={onClose} className="sheet-scrim drawer-scrim fixed inset-0 z-[60]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={move} />
      <m.div ref={ref} role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1}
        className="drawer fixed bottom-2 right-2 top-2 z-[61] flex w-[min(86vw,340px)] flex-col gap-4 overflow-y-auto px-4 pb-4 pt-[calc(var(--safe-t)+12px)] outline-none"
        initial={reduced ? { opacity: 0 } : { transform: 'translateX(108%)' }} animate={reduced ? { opacity: 1 } : { transform: 'translateX(0%)' }} exit={reduced ? { opacity: 0 } : { transform: 'translateX(108%)' }} transition={move}>
        <div className="flex justify-end">
          <button type="button" aria-label="Close menu" onClick={onClose} className="sheet-close -mr-2 grid size-12 place-items-center rounded-full text-muted"><Icon name="close" /></button>
        </div>
        <div className="-mt-4 flex flex-col items-center text-center">
          {photo
            ? <img src={photo} alt="" className="size-20 rounded-full ring-2 ring-[var(--gold)] ring-offset-4 ring-offset-bg" />
            : <span aria-hidden="true" className="grid size-20 place-items-center rounded-full bg-ink text-2xl font-medium text-on-ink ring-2 ring-[var(--gold)] ring-offset-4 ring-offset-bg">{(name[0] ?? 'T').toUpperCase()}</span>}
          <p className="serif mt-4 text-2xl leading-7">{name || 'Your space'}</p>
          <p className="mt-0.5 max-w-full truncate text-sm text-muted">{email ?? 'Saved on this phone'}</p>
        </div>

        <div role="radiogroup" aria-label="Appearance" className="relative grid shrink-0 grid-cols-3 rounded-full bg-tint p-1">
          <span aria-hidden="true" className="absolute bottom-1 left-1 top-1 w-[calc((100%-8px)/3)] rounded-full bg-surface shadow-sm transition-transform duration-300 ease-out"
            style={{ transform: `translateX(${THEMES.findIndex(([v]) => v === settings.theme) * 100}%)` }} />
          {THEMES.map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={settings.theme === v} onClick={() => onChange({ theme: v })}
              className={`relative h-12 rounded-full text-sm font-semibold ${settings.theme === v ? '' : 'text-muted'}`}>{label}</button>
          ))}
        </div>

        <div className="shrink-0 rounded-2xl bg-surface">
          <div className={row}><span className="text-[15px]">Reminders</span><Toggle label="Reminders" checked={settings.remindersOn} onChange={() => { if (settings.remindersOn) onChange({ remindersOn: false }); else leave(onReminders) }} /></div>
          <div className={row}><span className="text-[15px]">Sound</span><Toggle label="Sound" checked={settings.sound} onChange={() => onChange({ sound: !settings.sound })} /></div>
          <div className={row}><span className="text-[15px]">Christian mode</span><Toggle label="Christian mode" checked={!!settings.christian} onChange={() => onChange({ christian: !settings.christian, faithQuotes: !settings.christian })} /></div>
        </div>

        <nav className="shrink-0 rounded-2xl bg-surface py-1">
          {LINKS.map(([page, label, icon]) => (
            <button key={label} type="button" onClick={() => go(page)} className={`${row} w-full text-left`}>
              <span className="flex items-center gap-3 text-[15px]"><span className="text-muted"><Icon name={icon} size={18} /></span>{label}</span>
              <span className="text-muted"><Icon name="chevronRight" size={16} /></span>
            </button>
          ))}
        </nav>
      </m.div>
    </>
  )
}
