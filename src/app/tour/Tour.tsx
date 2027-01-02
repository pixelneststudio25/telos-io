import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackLayer } from '../../lib/backstack'
import { claimSessionPrompt } from '../../lib/sessionPrompt'
import { goToStep, readTour, seeTip, skipTour, tipDue, turnOffTips } from '../../lib/tour'
import { FIRST_TOUR, TIPS, type TourScreen, type TourStep } from '../../lib/tourSteps'
import dawn from '../../assets/onboarding/dawn.webp'
import trail from '../../assets/onboarding/trailhead.webp'
import camp from '../../assets/onboarding/camp.webp'
import './tour.css'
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

interface SpotProps { anchor: string; label: string; art?: string; children: React.ReactNode; onEscape: () => void }

/** Room between the card and the control, for the arrow. */
const GAP = 64

/** Dims the screen, leaves one control in a soft light and draws an arrow to it. Touches are held, so looking changes nothing. */
export function Spotlight({ anchor, label, art, children, onEscape }: SpotProps) {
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
  const vh = window.innerHeight, vw = window.innerWidth
  const low = !!box && box.top + box.height / 2 > vh / 2
  const place = !box ? { top: vh * 0.3 } : low ? { bottom: vh - box.top + GAP } : { top: box.top + box.height + GAP }
  // The arrow leaves the card near the middle and lands just short of the control.
  const tipX = box ? box.left + box.width / 2 : 0
  const tipY = box ? (low ? box.top - 8 : box.top + box.height + 8) : 0
  const fromX = vw / 2 + (tipX > vw / 2 ? -20 : 20)
  const fromY = box ? (low ? box.top - GAP + 2 : box.top + box.height + GAP - 2) : 0
  const dir = low ? 1 : -1
  const midY = (fromY + tipY) / 2
  const d = `M${fromX} ${fromY} C ${fromX} ${midY}, ${tipX} ${fromY}, ${tipX} ${tipY - 10 * dir}`
  return createPortal(
    <div data-testid="tour" className="fixed inset-0 z-[45] overflow-hidden">
      <div aria-hidden="true" className="tour-light"
        style={box ? { top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 } : { top: -40, left: -40, width: 0, height: 0 }} />
      {box && <svg key={`${tipX}:${tipY}`} aria-hidden="true" className="tour-arrow" width={vw} height={vh}>
        <path d={d} pathLength={1} />
        <path className="tour-head" d={`M${tipX} ${tipY} L${tipX - 7} ${tipY - 14 * dir} Q${tipX} ${tipY - 9 * dir} ${tipX + 7} ${tipY - 14 * dir} Z`} />
      </svg>}
      <section role="dialog" aria-labelledby={id} data-testid="tour-card" style={place} className="tour-card">
        {art && <div aria-hidden="true" className="tour-art" style={{ backgroundImage: `url(${art})` }} />}
        <div className="p-4">
          <h2 id={id} className="serif text-[20px] leading-7">{label}</h2>
          {children}
        </div>
      </section>
    </div>, document.body)
}

const ART = [dawn, trail, camp]

export interface TourProps {
  screen: TourScreen
  /** Something full-screen is open. */
  blocked?: boolean
  onVisible?: (visible: boolean) => void
  onEnd?: () => void
  settleMs?: number
}

/** One tab tip per visit to the app. */
let tipShown = false
export const resetTipForTests = () => { tipShown = false }

export function Tour({ screen, blocked = false, onVisible, onEnd, settleMs = SETTLE_MS }: TourProps) {
  const [state, setState] = useState(readTour)
  const [at, setAt] = useState(() => Math.min(readTour()?.at ?? 0, FIRST_TOUR.length - 1))
  const [ready, setReady] = useState(false)
  const [trying, setTrying] = useState(false)
  const [tip, setTip] = useState<TourStep | null>(null)
  const sheetOpen = useSheetOpen()
  const first = !!state?.active

  useEffect(() => {
    setReady(false); setTip(null); setTrying(false)
    const t = setTimeout(() => setReady(true), settleMs)
    return () => clearTimeout(t)
  }, [screen, settleMs])
  // A tab tip waits until its control is on screen.
  useEffect(() => {
    const next = TIPS[screen]
    if (first || !ready || !next || tipShown || blocked || sheetOpen || !tipDue(screen)) return
    const t = setInterval(() => { if (measure(next.anchor)) { tipShown = true; setTip(next); clearInterval(t) } }, 200)
    return () => clearInterval(t)
  }, [first, ready, screen, blocked, sheetOpen])

  const step = first ? (screen === 'today' ? FIRST_TOUR[at] : undefined) : tip?.screen === screen ? tip : undefined
  const visible = ready && !blocked && !sheetOpen && !!step
  useEffect(() => { if (visible && first && !state?.replay) claimSessionPrompt() }, [visible, first, state?.replay])
  useEffect(() => { onVisible?.(visible) }, [visible, onVisible])
  useEffect(() => () => onVisible?.(false), [onVisible])
  if (!visible || !step) return null

  const go = (n: number) => { setTrying(false); goToStep(n); setAt(n) }
  const end = () => {
    if (first) { skipTour(); setState(readTour()) } else { seeTip(screen); setTip(null) }
    onVisible?.(false); onEnd?.()
  }
  const last = !first || at === FIRST_TOUR.length - 1
  return (
    <Spotlight anchor={step.anchor} label={step.title} art={trying ? undefined : ART[first ? at : 0]} onEscape={first && at ? () => go(at - 1) : end}>
      {first && <p className="mt-1 flex gap-1.5" role="status" aria-label={`Step ${at + 1} of ${FIRST_TOUR.length}`}>{FIRST_TOUR.map((s, i) => <span key={s.anchor} className={`h-1.5 rounded-full transition-all ${i === at ? 'w-5 bg-accent' : 'w-1.5 bg-[color-mix(in_srgb,var(--muted)_35%,transparent)]'}`} />)}</p>}
      <p className="mt-2 text-[15px] leading-6 text-muted">{step.body}</p>
      {trying && <Practice />}
      <div className="mt-3 flex items-center gap-1">
        {first && at > 0 && <button type="button" className={quiet} onClick={() => go(at - 1)}>Back</button>}
        {first && !last && <button type="button" className={quiet} onClick={end}>Skip</button>}
        {!first && <button type="button" className={quiet} onClick={() => { turnOffTips(); setTip(null); onVisible?.(false); onEnd?.() }}>Turn off tips</button>}
        {step.practice && !trying && <button type="button" className={quiet} onClick={() => setTrying(true)}>Try it</button>}
        <button type="button" className="btn btn-primary ml-auto min-h-12 shrink-0 px-4" onClick={() => (last ? end() : go(at + 1))}>{last ? 'Got it' : 'Next'}</button>
      </div>
    </Spotlight>
  )
}
