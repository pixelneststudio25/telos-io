import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackLayer } from '../../lib/backstack'
import { claimSessionPrompt } from '../../lib/sessionPrompt'
import { goToStep, readTour, skipTour } from '../../lib/tour'
import { tourSteps, type TourScreen, type TourStep } from '../../lib/tourSteps'
import { Practice } from '../help/Practice'

export const SETTLE_MS = 500
const quiet = 'min-h-12 shrink-0 whitespace-nowrap rounded-full px-2.5 text-[15px] font-semibold text-muted'

interface Box { top: number; left: number; width: number; height: number }
const PAD = 6

// Tabs kept in the background are hidden with display: none, so skip anything inside one.
const findAnchor = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)].find((el) => !el.closest('[style*="display: none"]')) ?? null
/** A control the person can actually use right now: present, enabled and not hidden (the Add button hides while scrolling down). */
const usable = (el: HTMLElement | null): el is HTMLElement => !!el && !(el as HTMLButtonElement).disabled && !el.closest('[aria-hidden="true"]')

function measure(id: string | null): Box | null {
  if (!id) return null
  const el = findAnchor(id)
  if (!usable(el)) return null
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null
}
const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)

/** The live position of the highlighted control. Polls lightly, and follows scrolling and resizing at once. */
function useAnchorBox(id: string | null, on: boolean): Box | null {
  const [box, setBox] = useState<Box | null>(null)
  useEffect(() => {
    if (!id || !on) { setBox(null); return }
    const update = () => { const next = measure(id); setBox((prev) => (same(prev, next) ? prev : next)) }
    update()
    const timer = setInterval(update, 150)
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    window.visualViewport?.addEventListener('resize', update)
    return () => {
      clearInterval(timer)
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('resize', update)
    }
  }, [id, on])
  return box
}

/** True while any bottom sheet is open (Sheet sets this flag on the page), so a mark never sits on top of one. */
function useSheetOpen(): boolean {
  const flag = () => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-sheet-open')
  const [open, setOpen] = useState(flag)
  useEffect(() => {
    const mo = new MutationObserver(() => setOpen(flag()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sheet-open'] })
    setOpen(flag())
    return () => mo.disconnect()
  }, [])
  return open
}

interface SpotProps { anchor: string; label: string; children: React.ReactNode; onEscape: () => void }

/** Dims the screen around one control. Touches are held, so looking never changes anything. */
export function Spotlight({ anchor, label, children, onEscape }: SpotProps) {
  const id = useId()
  const box = useAnchorBox(anchor, true)
  useBackLayer(true, onEscape)
  useEffect(() => {
    const el = findAnchor(anchor)
    if (el && getComputedStyle(el).position !== 'fixed') el.scrollIntoView?.({ block: 'center' })
  }, [anchor, box === null]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onEscape() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onEscape])
  const vh = window.innerHeight
  const low = !!box && box.top + box.height / 2 > vh / 2
  // Without a control to point at, the card still shows, so nobody gets stuck.
  const place = !box ? { top: vh * 0.3 } : low ? { bottom: vh - box.top + PAD + 12 } : { top: box.top + box.height + PAD + 12 }
  return createPortal(
    <div data-testid="tour" className="fixed inset-0 z-[45] overflow-hidden">
      <div aria-hidden="true" className="absolute rounded-[20px] border-2 border-gold transition-all duration-300 motion-reduce:transition-none"
        style={{ ...(box ? { top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 } : { top: -10, left: -10, width: 0, height: 0 }), boxShadow: '0 0 0 9999px rgb(6 12 28 / 0.68)' }} />
      <section role="dialog" aria-labelledby={id} data-testid="tour-card" style={place}
        className="fixed left-1/2 max-h-[70vh] w-[min(calc(100vw-32px),360px)] -translate-x-1/2 overflow-y-auto rounded-[18px] bg-surface p-4 shadow-[var(--shadow-float)]">
        <h2 id={id} className="serif text-[20px] leading-7">{label}</h2>
        {children}
      </section>
    </div>, document.body)
}

export interface TourProps {
  screen: TourScreen
  leagues: boolean
  onTab: (t: TourScreen) => void
  /** Something full-screen is open, such as Replay setup. */
  blocked?: boolean
  onVisible?: (visible: boolean) => void
  onEnd?: () => void
  settleMs?: number
}

export function Tour({ screen, leagues, onTab, blocked = false, onVisible, onEnd, settleMs = SETTLE_MS }: TourProps) {
  const steps = tourSteps(leagues)
  const [at, setAt] = useState(() => Math.min(readTour()?.at ?? 0, steps.length - 1))
  const [replay] = useState(() => !!readTour()?.replay)
  const [ready, setReady] = useState(false)
  const [trying, setTrying] = useState(false)
  const step: TourStep = steps[at]!

  useEffect(() => { onTab(step.screen) }, [at]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // The first mark takes the session, so the install offer waits for the next visit.
    const t = setTimeout(() => { if (!replay) claimSessionPrompt(); setReady(true) }, settleMs)
    return () => clearTimeout(t)
  }, [replay, settleMs])
  const sheetOpen = useSheetOpen()
  const visible = ready && !blocked && !sheetOpen && screen === step.screen
  useEffect(() => { onVisible?.(visible) }, [visible, onVisible])
  useEffect(() => () => onVisible?.(false), [onVisible])

  const go = (n: number) => { setTrying(false); goToStep(n); setAt(n) }
  const end = () => { skipTour(); onVisible?.(false); onEnd?.() }
  if (!visible) return null
  const last = at === steps.length - 1
  return (
    <Spotlight anchor={step.anchor} label={step.title} onEscape={at ? () => go(at - 1) : end}>
      <p className="text-xs font-semibold text-accent-text" aria-live="polite">{at + 1} of {steps.length}</p>
      <p className="mt-1 text-[15px] leading-6 text-muted">{step.body}</p>
      {trying && <Practice />}
      <div className="mt-3 flex items-center gap-1">
        {at > 0 && <button type="button" className={quiet} onClick={() => go(at - 1)}>Back</button>}
        {!last && <button type="button" className={quiet} onClick={end}>Skip</button>}
        {step.practice && !trying && <button type="button" className={quiet} onClick={() => setTrying(true)}>Try it</button>}
        <button type="button" className="btn btn-primary ml-auto min-h-12 shrink-0 px-4" onClick={() => (last ? end() : go(at + 1))}>{last ? 'Finish' : 'Next'}</button>
      </div>
    </Spotlight>
  )
}
