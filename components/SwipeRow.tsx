import { useRef, useState, type ReactNode } from 'react'
import { m } from 'motion/react'
import { Icon, type IconName } from '../icons'
import { spring } from '../motion/tokens'

export interface SwipeAction { label: string; icon: IconName; onClick: () => void; disabled?: boolean; tone?: 'tint' | 'accent' | 'ink'; hint?: string }
export type Side = 'left' | 'right'
const W = 84
const tone = { tint: 'bg-tint text-ink', accent: 'bg-accent text-on-ink', ink: 'bg-ink text-on-ink' } as const

/**
 * Swipe a row. Left reveals the trailing actions (Skip, Shield), right reveals the leading action (Edit).
 * Springs open past 40% or a flick, rubber-bands at the ends, ticks once when it commits.
 * The action buttons are real buttons, so keyboard and screen reader users reach them with Tab (focus opens the row).
 */
export function SwipeRow({ open, onOpenChange, disabled = false, leading = [], trailing = [], onTick, children }: {
  open: Side | null; onOpenChange: (s: Side | null) => void; disabled?: boolean; leading?: SwipeAction[]; trailing?: SwipeAction[]; onTick?: () => void; children: ReactNode
}) {
  const lw = leading.length * W, tw = trailing.length * W
  const crossed = useRef(false)
  // Each release bumps `settles`, which nudges the animation target by 0.01 px so the row always springs
  // to its resting place, even when it ends up where the state already said it was.
  const [settles, setSettles] = useState(0)
  const [dragging, setDragging] = useState(false)
  const shown = dragging || open !== null
  const target = (s: Side | null) => (s === 'left' ? -tw : s === 'right' ? lw : 0)
  const at = (offset: number) => target(open) + offset
  const settle = (s: Side | null) => { onOpenChange(s); setSettles((n) => n + 1) }
  const side = (s: Side | null) => (s === 'left' && !tw) || (s === 'right' && !lw) ? null : s

  return (
    <div className="relative overflow-hidden rounded-card">
      {lw > 0 && (
        <div className={`absolute inset-y-px left-0 flex transition-opacity duration-150 ${shown ? 'opacity-100' : 'opacity-0'}`} style={{ width: lw }}>
          {leading.map((a) => <ActionButton key={a.label} a={a} onFocus={() => onOpenChange('right')} onDone={() => settle(null)} />)}
        </div>
      )}
      {tw > 0 && (
        <div className={`absolute inset-y-px right-0 flex transition-opacity duration-150 ${shown ? 'opacity-100' : 'opacity-0'}`} style={{ width: tw }}>
          {trailing.map((a) => <ActionButton key={a.label} a={a} onFocus={() => onOpenChange('left')} onDone={() => settle(null)} />)}
        </div>
      )}
      <m.div className="relative bg-surface" initial={false} animate={{ x: target(open) + (settles % 2) * 0.01 }} transition={spring.soft}
        drag={disabled || (!lw && !tw) ? false : 'x'} dragDirectionLock dragMomentum={false} dragElastic={0.18}
        dragConstraints={{ left: -tw, right: lw }}
        onDragStart={() => setDragging(true)}
        onDrag={(_, info) => {
          const x = at(info.offset.x)
          const past = x < -tw * 0.4 || x > lw * 0.4
          if (past && !crossed.current) { crossed.current = true; onTick?.() }
          if (!past) crossed.current = false
        }}
        onDragEnd={(_, info) => {
          crossed.current = false
          setDragging(false)
          const x = at(info.offset.x)
          if (x < -tw * 0.4 || info.velocity.x < -500) settle(side('left'))
          else if (x > lw * 0.4 || info.velocity.x > 500) settle(side('right'))
          else settle(null)
        }}
        onClickCapture={(e) => { if (open) { e.stopPropagation(); e.preventDefault(); settle(null) } }}>
        {children}
      </m.div>
    </div>
  )
}

function ActionButton({ a, onFocus, onDone }: { a: SwipeAction; onFocus: () => void; onDone: () => void }) {
  return (
    <button type="button" disabled={a.disabled} onFocus={onFocus} onClick={() => { a.onClick(); onDone() }} aria-label={a.hint ? `${a.label}, ${a.hint}` : a.label}
      className={`flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium disabled:opacity-40 ${tone[a.tone ?? 'tint']}`}>
      <Icon name={a.icon} size={20} />
      <span>{a.label}</span>
      {a.hint && <span className="-mt-1 text-[10px] opacity-70" aria-hidden="true">{a.hint}</span>}
    </button>
  )
}
