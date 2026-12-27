import { useEffect, useState, type CSSProperties } from 'react'
import { useReducedMotion } from 'motion/react'
import { CardPreview } from '../../components/CardPreview'
import { Sheet } from '../../components/Sheet'
import type { CeremonyPlan } from '../../domain/rewards'
import { haptic } from '../../lib/haptics'
import { drawCard } from '../../lib/shareCard'
import { useStageTurn } from '../../lib/stage'
import { playSound } from '../../lib/sound'
import { Icon } from '../../icons'
import { badgeArt, badgeIcon, badgeNote, badgeTitle, ceremony } from '../progress/badgeCopy'

const COLOURS = ['var(--accent)', 'var(--gold)', 'var(--ink)']
/** Up to 12 bits, like the streak milestone. Balanced gets a lighter burst; Quiet never reaches this sheet. */
export const MAX_PARTICLES = 12

/**
 * The sheet that celebrates a new badge. One sheet for everything earned together: it leads with the latest badge and lists
 * the others underneath. It stays until the person closes it (no timer), and the badge is already marked as seen by the
 * time it appears, so it can never come back. Sound and the buzz follow their settings; reduced motion drops the burst.
 */
export function BadgeCeremony({ open, plan, reward, haptics, sound, userName, onClose, onSeeAll }: {
  open: boolean; plan: CeremonyPlan; reward: 'balanced' | 'full'; haptics: boolean; sound: boolean; userName?: string; onClose: () => void; onSeeAll: () => void
}) {
  const reduced = useReducedMotion()
  const [preview, setPreview] = useState(false)
  const id = plan.headline
  const turn = useStageTurn(open)
  useEffect(() => {
    if (!open) return
    setPreview(false)
    haptic(haptics, 'success')
    playSound(sound && reward === 'full', 'milestone')
  }, [open, id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!id) return null

  const count = reduced ? 0 : reward === 'full' ? MAX_PARTICLES : 8
  const bits = Array.from({ length: count }, (_, i) => {
    const angle = ((i * 360) / Math.max(count, 1) - 90) * (Math.PI / 180)
    const dist = 110 + (i % 3) * 28
    return { i, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist }
  })
  const button = 'h-14 w-full rounded-control font-semibold'
  return (<>
    <CardPreview open={open && preview} onClose={() => setPreview(false)} title={ceremony.share} kind={badgeArt[id]}
      draw={(ctx, o, c) => drawCard(ctx, badgeArt[id], { headline: badgeTitle[id], sub: badgeNote[id], medal: id.startsWith('streak-') ? id.slice(7) : undefined, name: c.showName ? userName : undefined }, o)}
      hasName={!!userName} filename={`telos-${id}.png`} message={`${badgeTitle[id]} on Telos`} alt={`${badgeTitle[id]} card`} />
    <Sheet open={open && turn && !preview} onClose={onClose} title={ceremony.title} size="auto"
      footer={<div className="grid gap-2 pb-2">
        <button type="button" onClick={onClose} className={`${button} bg-ink text-on-ink`}>{ceremony.done}</button>
        <button type="button" onClick={() => setPreview(true)} className={`${button} bg-tint`}>{ceremony.share}</button>
        <button type="button" onClick={onSeeAll} className="h-12 w-full font-semibold text-accent">{ceremony.seeAll}</button>
      </div>}>
      <div data-testid="badge-ceremony" className="pb-4 pt-2 text-center">
        <div className="relative mx-auto grid size-36 place-items-center">
          {bits.length > 0 && <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">{bits.map((b) =>
            <i key={b.i} data-testid="confetti-bit" className="confetti-bit absolute size-2 rounded-[2px]" style={{ background: COLOURS[b.i % 3], '--dx': `${b.dx}px`, '--dy': `${b.dy}px` } as CSSProperties} />)}</div>}
          <div className="ms-badge grid size-32 place-items-center rounded-full bg-tint shadow-[inset_0_0_0_3px_var(--gold)]" style={{ color: 'var(--gold)' }}>
            <Icon name={badgeIcon[id]} size={56} />
          </div>
        </div>
        <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{ceremony.kicker}</p>
        <p data-testid="ceremony-title" className="ms-number serif mt-1 text-[30px] leading-9">{badgeTitle[id]}</p>
        <p className="mt-1 text-[15px] leading-6 text-muted">{badgeNote[id]}</p>
        {plan.also.length > 0 && (
          <div data-testid="ceremony-also" className="mt-4">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{ceremony.also}</p>
            <ul className="m-0 mt-1 list-none p-0 text-[15px] leading-6">{[...plan.also].reverse().map((b) => <li key={b}>{badgeTitle[b]}</li>)}</ul>
          </div>
        )}
      </div>
    </Sheet>
  </>)
}

export default BadgeCeremony
