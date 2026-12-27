import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { MILESTONE_MESSAGES } from '../../domain/habitsView'
import { drawMilestoneCard, renderCardBlob, shareImage, streakKind } from '../../lib/shareCard'

const COLOURS = ['var(--accent)', 'var(--gold)', 'var(--ink)']
/** Up to 12 bits (spec). Balanced gets a lighter burst; Quiet gets none because it never reaches this screen. */
export const MAX_PARTICLES = 12

/**
 * Milestone sheet. It rises from the bottom, the badge springs in, and gold sweeps across the number.
 * Tap anywhere to dismiss; it also leaves by itself after 3 s. Particles are decorative (aria-hidden) plain CSS.
 * Reduced motion drops the rise, spring, sweep and particles (see app.css).
 */
export default function Celebration({ milestone, particles, newBest = false, onClose }: { milestone: number; particles: number; newBest?: boolean; onClose: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [note, setNote] = useState('')
  useEffect(() => { timer.current = setTimeout(onClose, 3000); return () => clearTimeout(timer.current) }, [onClose])
  // Sharing keeps the sheet open until the person taps it away, so the share dialog is never cut off.
  const share = async () => {
    clearTimeout(timer.current)
    const blob = await renderCardBlob(streakKind(milestone), (ctx, o) => drawMilestoneCard(ctx, milestone, MILESTONE_MESSAGES[milestone] ?? '', newBest, o))
    if (!blob) { setNote('Couldn’t make the card here.'); return }
    const r = await shareImage(blob, `telos-${milestone}-day-streak.png`, `${milestone} day streak on Telos`)
    setNote(r === 'saved' ? 'Saved to your downloads.' : r === 'failed' ? 'Couldn’t share or save.' : '')
  }
  const count = Math.max(0, Math.min(MAX_PARTICLES, Math.floor(particles)))
  const bits = Array.from({ length: count }, (_, i) => {
    const angle = ((i * 360) / Math.max(count, 1) - 90) * (Math.PI / 180)
    const dist = 110 + (i % 3) * 28
    return { i, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist }
  })
  return <div role="status" data-testid="celebration" onClick={onClose} className="ms-scrim fixed inset-0 z-[70] flex items-end bg-[rgb(10_18_34/0.5)]">
    <div className="ms-sheet relative w-full rounded-t-[28px] bg-bg px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 text-center">
      <div className="relative mx-auto grid size-36 place-items-center">
        {bits.length > 0 && <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">{bits.map((b) =>
          <i key={b.i} data-testid="confetti-bit" className="confetti-bit absolute size-2 rounded-[2px]" style={{ background: COLOURS[b.i % 3], '--dx': `${b.dx}px`, '--dy': `${b.dy}px` } as CSSProperties} />)}</div>}
        <div className="ms-badge grid size-32 place-items-center rounded-full bg-tint shadow-[inset_0_0_0_3px_var(--gold)]">
          <p className="ms-number serif text-[64px] leading-[64px]">{milestone}</p>
        </div>
      </div>
      <p className="mt-4 font-semibold">day streak</p>
      {newBest && <p data-testid="new-best" className="mx-auto mt-2 w-fit rounded-full bg-tint px-3 py-1 text-xs font-semibold text-gold">New best streak</p>}
      <p className="mt-1 text-sm text-muted">{MILESTONE_MESSAGES[milestone]}</p>
      <button type="button" onClick={(e) => { e.stopPropagation(); void share() }} className="mx-auto mt-5 h-12 rounded-control bg-ink px-8 font-semibold text-on-ink">Share this</button>
      <p aria-live="polite" className="mt-3 min-h-4 text-xs text-muted">{note || 'Tap anywhere to continue'}</p>
    </div>
  </div>
}
