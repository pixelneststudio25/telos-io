import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { pushLayer } from '../lib/backstack'
import { cardArt, drawCard, type CardKind, type CardText } from '../lib/shareCard'
import { playSound } from '../lib/sound'
import { useStageTurn } from '../lib/stage'
import { CardPreview } from './CardPreview'

const COLOURS = ['#E8C25A', '#5BA8CF', '#EAEFF7']

export interface MomentProps {
  kind: CardKind
  /** The words on screen and on the shared card. */
  words: CardText
  /** "cinematic" adds the slow zoom, light rays and a longer entrance. */
  level: 'full' | 'cinematic'
  particles: number
  sound: boolean
  onClose: () => void
  testId: string
  userName?: string
  habitName?: string
}

/**
 * A full-screen celebration: the milestone's picture, a gold medal and two lines. It stays until the person closes it,
 * waits its turn behind any other celebration, and holds still when the phone asks for reduced motion.
 */
export function Moment(props: MomentProps) {
  const turn = useStageTurn()
  return turn ? <MomentScreen {...props} /> : null
}

function MomentScreen({ kind, words, level, particles, sound, onClose, testId, userName, habitName }: MomentProps) {
  const [preview, setPreview] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => { playSound(sound, level === 'cinematic' ? 'cinematic' : 'milestone') }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (preview) return
    const previous = document.activeElement as HTMLElement | null
    ref.current?.focus()
    // Capture, so a sheet waiting underneath does not also act on Escape or Tab.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return }
      if (e.key !== 'Tab') return
      e.stopPropagation()
      const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('button') ?? [])
      const at = items.indexOf(document.activeElement as HTMLElement)
      e.preventDefault()
      items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
    }
    window.addEventListener('keydown', onKey, true)
    const release = pushLayer(() => close.current())
    return () => { window.removeEventListener('keydown', onKey, true); release(); previous?.focus?.() }
  }, [preview])

  if (preview) {
    return <CardPreview open onClose={() => setPreview(false)} title="Share this" kind={kind}
      draw={(ctx, o, c) => drawCard(ctx, kind, { ...words, kicker: c.showHabit ? habitName : words.kicker, name: c.showName ? userName : undefined }, o)}
      hasName={!!userName} habitLabel={habitName ? 'Show the habit name' : undefined}
      filename={`telos-${kind}.png`} message={`${words.headline} on Telos`} alt={`${words.headline} card`} />
  }

  const bits = Array.from({ length: Math.max(0, particles) }, (_, i) => {
    const angle = ((i * 360) / Math.max(particles, 1) - 90) * (Math.PI / 180)
    const dist = 130 + (i % 3) * 36
    return { i, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist }
  })
  return createPortal(
    <div ref={ref} role="dialog" aria-modal="true" aria-label={`Celebration: ${words.headline}`} tabIndex={-1} data-testid={testId} data-level={level} onClick={onClose}
      className={`moment fixed inset-0 z-[70] flex flex-col items-center justify-end overflow-hidden bg-[#0B1220] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-white outline-none ${level === 'cinematic' ? 'moment-cinematic' : ''}`}>
      <img src={cardArt(kind)} alt="" className="moment-art absolute inset-0 size-full object-cover" onError={(e) => { e.currentTarget.hidden = true }} />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(6_12_26/0)_30%,rgb(6_12_26/0.75)_58%,rgb(6_12_26/0.96))]" />
      <div className="relative grid size-40 place-items-center">
        {level === 'cinematic' && <span aria-hidden="true" className="moment-rays absolute -inset-16 rounded-full" />}
        {bits.length > 0 && <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">{bits.map((b) =>
          <i key={b.i} data-testid="confetti-bit" className="confetti-bit absolute size-2 rounded-[2px]" style={{ background: COLOURS[b.i % 3], '--dx': `${b.dx}px`, '--dy': `${b.dy}px` } as CSSProperties} />)}</div>}
        <div className="ms-badge relative grid size-36 place-items-center rounded-full bg-[rgb(8_14_30/0.85)] shadow-[inset_0_0_0_7px_#D9A92E,0_0_48px_rgb(217_169_46/0.4)]">
          <p className="serif text-[56px] leading-none text-[#E8C25A]">{words.medal ?? '✓'}</p>
        </div>
      </div>
      <div role="status" className="moment-words relative mt-6">
        <p className="serif text-[36px] leading-[42px]">{words.headline}</p>
        {words.kicker && <p data-testid="new-best" className="mx-auto mt-2 w-fit rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#E8C25A]">{words.kicker}</p>}
        <p className="mt-2 text-[16px] leading-6 text-white/80">{words.sub}</p>
      </div>
      <div className="relative mt-8 grid w-full max-w-sm gap-2">
        <button type="button" onClick={(e) => { e.stopPropagation(); onClose() }} className="h-14 rounded-control bg-white font-semibold text-[#0B1220]">Continue</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); setPreview(true) }} className="h-12 rounded-control font-semibold text-white">Share this</button>
      </div>
    </div>,
    document.body,
  )
}
