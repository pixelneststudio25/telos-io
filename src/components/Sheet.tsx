import { pushLayer } from '../lib/backstack'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m, useDragControls, useReducedMotion } from 'motion/react'
import { Icon } from '../icons'
import { duration, spring } from '../motion/tokens'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/**
 * Bottom sheet. Rises on a soft spring, drag down to dismiss (follows the finger, closes on distance or velocity),
 * traps focus, closes on Escape, locks page scroll, restores focus on close.
 */
export function Sheet({ open, onClose, title, footer, pinned, children, size = 'full', raised = false, padded = true, backdrop }: { open: boolean; onClose: () => void; title: string; footer?: ReactNode; pinned?: ReactNode; children: ReactNode; size?: 'full' | 'auto'; /** Above the full-screen setup (z-60). */ raised?: boolean; /** Off for full-width content. */ padded?: boolean; /** A picture behind the whole sheet. The sheet then uses dark-theme text colours. */ backdrop?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const controls = useDragControls()
  // Callers often pass a fresh onClose on every render. Keep it in a ref so the focus setup below runs once per open,
  // not on every keystroke (which used to pull focus out of text fields and drop the keyboard).
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const el = ref.current
    const items = () => (el ? Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)) : [])
    ;(items()[0] ?? el)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return }
      if (e.key !== 'Tab') return
      const f = items()
      if (!f.length) { e.preventDefault(); return }
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    const releaseBack = pushLayer(() => closeRef.current()) // the phone's Back button closes the sheet
    document.documentElement.style.overflow = 'hidden'
    document.documentElement.dataset.sheetOpen = ''
    const viewport = window.visualViewport
    const syncKeyboard = () => {
      const inset = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0
      document.documentElement.style.setProperty('--keyboard-inset', `${inset}px`)
      // Keyboard up: shrink the footer and keep the field being typed in on screen.
      const up = inset > 80
      document.documentElement.toggleAttribute('data-kb', up)
      const field = document.activeElement
      if (up && field instanceof HTMLElement && field.matches('input,textarea') && el?.contains(field)) requestAnimationFrame(() => field.scrollIntoView?.({ block: 'center' }))
    }
    syncKeyboard()
    viewport?.addEventListener('resize', syncKeyboard)
    viewport?.addEventListener('scroll', syncKeyboard)
    return () => {
      document.removeEventListener('keydown', onKey)
      releaseBack()
      viewport?.removeEventListener('resize', syncKeyboard)
      viewport?.removeEventListener('scroll', syncKeyboard)
      document.documentElement.style.overflow = ''
      document.documentElement.style.removeProperty('--keyboard-inset')
      delete document.documentElement.dataset.sheetOpen
      document.documentElement.removeAttribute('data-kb')
      previous?.focus?.()
    }
  }, [open])

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <m.div key="scrim" data-testid="scrim" onClick={onClose} className={`fixed inset-0 ${raised ? 'z-[64]' : 'z-40'} sheet-scrim`}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.move }} />
          <m.div key="sheet" ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
            className={`fixed inset-x-0 sheet-panel bottom-[calc(var(--keyboard-inset,0px)+8px)] ${raised ? 'z-[65]' : 'z-50'} mx-auto flex ${size === 'full' ? 'h-[min(90dvh,calc(100dvh-var(--keyboard-inset,0px)))]' : 'max-h-[min(90dvh,calc(100dvh-var(--keyboard-inset,0px)))]'} max-w-[464px] flex-col overflow-hidden pb-[var(--safe-b)] outline-none ${backdrop ? 'sheet-scene' : ''}`}
            initial={reduced ? { opacity: 0 } : { y: '112%' }} animate={reduced ? { opacity: 1 } : { y: 0 }} exit={reduced ? { opacity: 0 } : { y: '112%' }}
            transition={reduced ? { duration: duration.feedback } : spring.sheet}
            drag={reduced ? false : 'y'} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.7 }} dragListener={false} dragControls={controls}
            onDragEnd={(_, info) => { if (info.offset.y > 140 || info.velocity.y > 600) onClose() }}>
            {backdrop && <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">{backdrop}</div>}
            <div className="shrink-0 touch-none" onPointerDown={(e) => controls.start(e)} data-testid="sheet-grip">
            <div className="mx-auto mt-3 h-1 w-9 rounded-full bg-[var(--gold)] opacity-60" aria-hidden="true" />
            <div className="flex min-h-14 items-center justify-between gap-3 px-6 pt-1">
              <h2 className="serif min-w-0 break-words py-2 text-[24px] font-medium leading-7">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="sheet-close -mr-3 grid size-12 shrink-0 place-items-center rounded-full text-muted"><Icon name="close" /></button>
            </div>
            </div>
            {pinned && <div className="shrink-0">{pinned}</div>}
            <div className={`min-h-0 flex-1 overflow-y-auto ${padded ? 'px-6' : ''}`}>{children}</div>
            {footer && <div className="sheet-footer shrink-0 px-6 pb-2 pt-3">{footer}</div>}
          </m.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}
