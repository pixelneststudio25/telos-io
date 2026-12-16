import { m, useReducedMotion } from 'motion/react'
import { useMemo } from 'react'
import { DigitRoll } from '../../components/DigitRoll'
import { GoalLine } from '../../components/GoalLine'
import { levelView } from '../../domain/level'
import type { Data } from '../../domain/types'
import { riseItem } from '../../motion/tokens'
import { levelCopy } from './badgeCopy'

/**
 * Where the person stands in levels. Hidden until level 1 and in Quiet reward style. Only Full rolls the number when the
 * level changes while the card is on screen; Balanced shows it plainly.
 */
export function LevelCard({ data }: { data: Data }) {
  const reduced = useReducedMotion()
  const v = useMemo(() => levelView(data), [data.logs, data.habits, data.settings.rewards?.levelSeen]) // eslint-disable-line react-hooks/exhaustive-deps
  if (data.settings.reward === 'quiet' || v.level < 1) return null
  const roll = data.settings.reward === 'full'
  return (
    <m.section variants={riseItem(reduced)} aria-labelledby="progress-level" data-testid="progress-level">
      <h2 id="progress-level" className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{levelCopy.title}</h2>
      <div className="rounded-card bg-surface p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p data-testid="level-chip" className="serif flex items-baseline gap-2 text-[34px] leading-[40px]">
            <span className="text-[15px] font-semibold leading-5 text-muted">{levelCopy.label}</span>
            {roll ? <DigitRoll value={v.level} /> : <span className="tabular-nums">{v.level}</span>}
          </p>
          <p data-testid="level-progress" className="text-right text-[13px] leading-5 text-muted">{levelCopy.toNext(v.into, v.needed, v.level + 1)}</p>
        </div>
        <GoalLine value={Math.min(1, v.into / v.needed)} thick className="mt-3" label={levelCopy.toNext(v.into, v.needed, v.level + 1)} />
        <p className="mt-3 text-[13px] leading-5 text-muted">{levelCopy.note}</p>
      </div>
    </m.section>
  )
}
