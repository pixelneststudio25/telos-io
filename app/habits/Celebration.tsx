import { useEffect, type CSSProperties } from 'react'
import { MILESTONE_MESSAGES } from '../../domain/habitsView'

const COLOURS = ['var(--accent)', 'var(--gold)', 'var(--ink)']
const BITS = 24

/**
 * Milestone moment. Tap anywhere to dismiss; it also leaves by itself after 2.8 s.
 * Confetti is decorative (aria-hidden) and plain CSS. Reduced motion hides it and the pop (see app.css).
 */
export default function Celebration({ milestone, confetti, onClose }: { milestone: number; confetti: boolean; onClose: () => void }) {
  useEffect(() => { const t = setTimeout(onClose, 2800); return () => clearTimeout(t) }, [onClose])
  const bits = confetti ? Array.from({ length: BITS }, (_, i) => {
    const angle = (i * 15 * Math.PI) / 180
    const dist = 90 + Math.random() * 100
    return { i, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist }
  }) : []
  return <div role="status" data-testid="celebration" onClick={onClose} className="fixed inset-0 z-[70] grid place-items-center bg-[rgb(10_18_34/0.5)]" style={{ animation: 'pop-in .25s ease-out both' }}>
    {bits.length > 0 && <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">{bits.map((b) =>
      <i key={b.i} data-testid="confetti-bit" className="confetti-bit absolute size-2 rounded-[2px]" style={{ background: COLOURS[b.i % 3], '--dx': `${b.dx}px`, '--dy': `${b.dy}px` } as CSSProperties} />)}</div>}
    <div className="pop-in rounded-[28px] bg-bg px-9 py-7 text-center">
      <p className="serif text-[72px] leading-[72px] text-gold">{milestone}</p>
      <p className="font-semibold">day streak</p>
      <p className="mt-1 text-sm text-muted">{MILESTONE_MESSAGES[milestone]}</p>
    </div>
  </div>
}
