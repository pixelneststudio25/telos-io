import { Button } from '../../components/Button'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { m, useReducedMotion } from 'motion/react'
import { claimSessionPrompt } from '../../lib/sessionPrompt'
import { completeTourStep, readTour, skipTour, type TourState, type TourStepId } from '../../lib/tour'
import { TOUR_STEPS, nextTourStep, tourPosition, type TourScreen } from '../../lib/tourSteps'
import type { Settings } from '../../domain/types'

/** How long a screen is allowed to settle before its mark appears. */
export const SETTLE_MS = 600
/** After the first completion, the Add mark waits, so it never lands on top of the "done · Undo" toast. */
export const ADD_HOLD_MS = 2200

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

export interface TourProps {
  /** The tab the person is on. */
  screen: TourScreen
  /** Habits done today. A rise is the "tap the circle" action, however it happened (tap, swipe, menu). */
  doneToday: number
  /** True while the Add habit sheet is open. */
  adding: boolean
  reward: Settings['reward']
  /** Something full-screen the tour cannot see (for example Replay setup) is open. */
  blocked?: boolean
  /** Tells the shell whether a mark is on screen, so install and reminder offers never stack on it. */
  onVisible?: (visible: boolean) => void
  /** The tour has finished or was skipped. */
  onEnd?: () => void
  settleMs?: number
  holdMs?: number
}

/**
 * Contextual coach marks. Each mark highlights the real control, asks the person to use it, and goes when they do.
 * It never blocks a tap, never traps focus and never moves it: the dim layer lets every touch through, the mark is
 * announced by a polite live region, and "Skip step" and "Skip tour" are always on the card. Escape hides the mark
 * until the next visit to that screen. The phone's Back button is left alone, so it keeps doing what it always does.
 * One interruption per session: the very first mark takes the session (so the install offer waits for the next
 * visit); later marks only appear on a screen the person opens themselves and never over a sheet.
 */
export function Tour({ screen, doneToday, adding, reward, blocked = false, onVisible, onEnd, settleMs = SETTLE_MS, holdMs = ADD_HOLD_MS }: TourProps) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const bodyId = useId()
  const [state, setState] = useState<TourState>(() => readTour() ?? { active: false, done: [] })
  const stateRef = useRef(state)
  stateRef.current = state
  const sheetOpen = useSheetOpen()
  const [settled, setSettled] = useState(false)
  const [held, setHeld] = useState(false)
  const [hiddenId, setHiddenId] = useState<string | null>(null)
  const [claimed, setClaimed] = useState(false)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (holdTimer.current) clearTimeout(holdTimer.current) }, [])

  const step = nextTourStep(state, screen)
  const stepId = step?.id ?? null

  // Each visit to a screen starts with a short settle, and an Escaped mark comes back.
  useEffect(() => {
    setSettled(false); setHiddenId(null)
    const t = setTimeout(() => setSettled(true), settleMs)
    return () => clearTimeout(t)
  }, [screen, settleMs])

  const finish = useCallback((id: TourStepId) => {
    if (stateRef.current.done.includes(id)) return
    const next = completeTourStep(id)
    stateRef.current = next
    setState(next)
    if (id === 'complete') {
      setHeld(true)
      if (holdTimer.current) clearTimeout(holdTimer.current)
      holdTimer.current = setTimeout(() => setHeld(false), holdMs)
    }
  }, [holdMs])

  // Action: a habit was completed (or already was when the first mark would have appeared).
  const prevDone = useRef(doneToday)
  useEffect(() => {
    const rose = doneToday > prevDone.current
    prevDone.current = doneToday
    if (rose || (doneToday > 0 && stepId === 'complete')) finish('complete')
  }, [doneToday, stepId, finish])

  // Action: the Add habit sheet opened, by the button or any other route.
  useEffect(() => { if (adding) finish('add') }, [adding, finish])

  const wants = !!step && settled && !(step.id === 'add' && held) && !sheetOpen && !blocked && hiddenId !== step.id
  const box = useAnchorBox(stepId, wants)
  const ready = wants && !!box
  const needsClaim = state.done.length === 0 && !state.replay
  useEffect(() => { if (ready && needsClaim && !claimed && claimSessionPrompt()) setClaimed(true) }, [ready, needsClaim, claimed])
  const visible = ready && (!needsClaim || claimed)

  const onVisibleRef = useRef(onVisible)
  onVisibleRef.current = onVisible
  useEffect(() => { onVisibleRef.current?.(visible) }, [visible])
  useEffect(() => () => onVisibleRef.current?.(false), [])

  const onEndRef = useRef(onEnd)
  onEndRef.current = onEnd
  useEffect(() => { if (!state.active) onEndRef.current?.() }, [state.active])

  // Action: tapping the highlighted control. The tap itself carries on to the control as normal.
  // A layout effect, so the listener exists as soon as the mark is drawn and an instant tap is not lost.
  const clickStep = visible && step?.by === 'click' ? step.id : null
  useLayoutEffect(() => {
    if (!clickStep) return
    const onClick = (e: MouseEvent) => { const el = findAnchor(clickStep); if (el && e.target instanceof Node && el.contains(e.target)) finish(clickStep) }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [clickStep, finish])

  // Escape hides this mark until the next visit to the screen.
  useLayoutEffect(() => {
    if (!visible || !stepId) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setHiddenId(stepId) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [visible, stepId])

  // A control below the fold (Challenges, for one) is brought into view once, before the mark is drawn around it.
  const scrolled = useRef<string | null>(null)
  useEffect(() => {
    if (!stepId || !wants || scrolled.current === stepId) return
    const el = findAnchor(stepId)
    if (!usable(el)) return
    scrolled.current = stepId
    if (getComputedStyle(el).position === 'fixed') return
    const r = el.getBoundingClientRect()
    if (r.top < 90 || r.bottom > window.innerHeight - 150) el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  }, [stepId, wants, box === null, reduced]) // eslint-disable-line react-hooks/exhaustive-deps

  const skipThisStep = () => { if (step) finish(step.id) }
  const endTour = () => { setState(skipTour()) }

  const still = !!reduced || reward === 'quiet'
  const hole = box && { top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 }
  const radius = box && Math.abs(box.width - box.height) < 4 ? 9999 : 20
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight
  const below = !!box && box.top + box.height / 2 < vh / 2
  const cardPos = box && (below ? { top: box.top + box.height + PAD + 12 } : { bottom: vh - box.top + PAD + 12 })

  return createPortal(
    <>
      <div role="status" aria-live="polite" className="sr-only">{visible && step ? `Tour, step ${tourPosition(step.id)} of ${TOUR_STEPS.length}. ${step.title}. ${step.body}` : ''}</div>
      {visible && step && hole && cardPos && (
        <m.div data-testid="tour" className="pointer-events-none fixed inset-0 z-[35] overflow-hidden"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: still ? 0 : 0.2 }}>
          {/* The dim layer is one big shadow around a hole. It never receives a touch. */}
          <div aria-hidden="true" className="absolute" style={{ ...hole, borderRadius: radius, boxShadow: '0 0 0 9999px rgb(10 18 34 / 0.55)' }} />
          {still
            ? <div aria-hidden="true" className="absolute border-2 border-accent" style={{ ...hole, borderRadius: radius }} />
            : <m.div aria-hidden="true" className="absolute border-2 border-accent" style={{ ...hole, borderRadius: radius }}
                animate={{ scale: [1, 1.05, 1], opacity: [0.95, 0.4, 0.95] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} />}
          <section aria-labelledby={titleId} aria-describedby={bodyId} data-testid="tour-card"
            className="pointer-events-auto fixed left-1/2 w-[min(calc(100vw-32px),360px)] -translate-x-1/2 rounded-card bg-surface p-4 shadow-[var(--shadow-float)]" style={cardPos}>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-accent-text">{tourPosition(step.id)} of {TOUR_STEPS.length}</p>
            <div aria-hidden="true" className="mt-2 flex gap-1.5">
              {TOUR_STEPS.map((s, i) => <span key={s.id} className={`h-1.5 rounded-full transition-all ${i + 1 === tourPosition(step.id) ? 'w-5 bg-[var(--accent)]' : 'w-1.5 bg-[color-mix(in_srgb,var(--muted)_35%,transparent)]'}`} />)}
            </div>
            <h2 id={titleId} className="serif mt-1 text-[20px] leading-7">{step.title}</h2>
            <p id={bodyId} className="mt-1 text-[15px] leading-6 text-muted">{step.body}</p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <Button variant="quiet" onClick={skipThisStep} className="-ml-3 min-h-12">Skip step</Button>
              <Button variant="quiet" onClick={endTour} className="-mr-3 min-h-12">Skip tour</Button>
            </div>
          </section>
        </m.div>
      )}
    </>,
    document.body,
  )
}
