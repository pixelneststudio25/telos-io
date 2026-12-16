import { useEffect, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { DigitRoll } from '../../components/DigitRoll'
import { haptic } from '../../lib/haptics'
import { playSound } from '../../lib/sound'
import { levelCopy } from '../progress/badgeCopy'

export const LEVEL_UP_MS = 3400
/** How long the old number shows before it rolls to the new one. */
export const ROLL_AFTER_MS = 450
/** The spoken line is added just after the pill mounts: a live region that arrives with its text already inside is often not read out. */
export const SAY_AFTER_MS = 100

/**
 * A small status line at the top of whatever screen the person is on: the old level rolls to the new one. Not a dialog and
 * not a request, so it takes no focus and no session; it goes by itself, or on a tap. Full reward style only (the shell decides).
 */
export function LevelUpPill({ from, to, haptics, sound, onDone }: { from: number; to: number; haptics: boolean; sound: boolean; onDone: () => void }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(reduced ? to : from)
  const [said, setSaid] = useState(false)
  useEffect(() => {
    haptic(haptics, 'success')
    playSound(sound, 'milestone')
    const roll = reduced ? undefined : setTimeout(() => setShown(to), ROLL_AFTER_MS)
    const say = setTimeout(() => setSaid(true), SAY_AFTER_MS)
    const end = setTimeout(onDone, LEVEL_UP_MS)
    return () => { if (roll) clearTimeout(roll); clearTimeout(say); clearTimeout(end) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div role="status" aria-live="polite" data-testid="level-up" onPointerDown={onDone}
      className="pop-in fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+12px)] z-[60] mx-auto flex w-fit items-center gap-2 rounded-full bg-ink px-5 py-3 text-on-ink shadow-lg">
      <span className="sr-only">{said ? levelCopy.reached(to) : ''}</span>
      <span aria-hidden="true" className="flex items-baseline gap-2">
        <span className="text-[13px] font-semibold uppercase tracking-[0.08em]">{levelCopy.label}</span>
        <span className="serif text-[28px] leading-8" style={{ color: 'var(--gold)' }}><DigitRoll value={shown} /></span>
      </span>
    </div>
  )
}

export default LevelUpPill
