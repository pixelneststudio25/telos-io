import { m, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import type { DateKey } from '../../domain/types'
import { habitPausedOn } from '../../domain/schedule'
import { Icon, type IconName } from '../../icons'
import type { HabitConsistency } from '../../domain/progress'
import { duration, ease } from '../../motion/tokens'
import { barDetail, barLabel, barsCopy } from './copy'

/** Fill is scaleX from the left, so only transform animates. Re-fills when the range changes. */
function Bar({ rate }: { rate: number | null }) {
  const reduced = useReducedMotion()
  const v = (rate ?? 0) / 100
  return (
    <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-tint">
      <m.div className="h-full origin-left rounded-full bg-progress" initial={reduced ? { opacity: 0, scaleX: v } : { scaleX: 0 }} animate={{ opacity: 1, scaleX: v }}
        transition={reduced ? { duration: duration.feedback } : { duration: duration.move, ease: ease.out }} data-testid="habit-bar-fill" />
    </div>
  )
}

const FIRST = 5

export function HabitBars({ rows, today, rangeLabel, onOpen }: { today: DateKey; rows: HabitConsistency[]; rangeLabel: string; onOpen?: (habitId: string) => void }) {
  const [all, setAll] = useState(false)
  // Paused habits with nothing done in this range go last, so they never fill the first screenful with zeros.
  const idle = (r: HabitConsistency) => Number(r.completed === 0 && habitPausedOn(r.habit, today))
  const sorted = [...rows].sort((a, b) => idle(a) - idle(b))
  const shown = all ? sorted : sorted.slice(0, FIRST)
  return (
    <section aria-labelledby="bars-title" data-testid="progress-bars">
      <div className="flex items-baseline justify-between">
        <h2 id="bars-title" className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{barsCopy.title}</h2>
        <span className="text-[13px] text-muted">{rangeLabel}</span>
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 rounded-card bg-surface p-4 text-[15px] leading-6 text-muted">{barsCopy.empty}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {shown.map((r) => (
            <li key={r.habit.id}>
              <button type="button" onClick={() => onOpen?.(r.habit.id)} aria-label={barLabel(r)} data-testid="habit-bar"
                className="flex min-h-12 w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left active:scale-[0.99]">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-tint text-muted"><Icon name={r.habit.icon as IconName} size={20} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-semibold">{r.habit.name}</span>
                    <span className="shrink-0 text-[15px] font-semibold tabular-nums">{r.rate === null ? <span className="text-[13px] font-normal text-muted">{barsCopy.forming}</span> : `${r.rate}%`}</span>
                  </span>
                  <Bar rate={r.rate} />
                  <span className="mt-1.5 block text-[13px] leading-4 text-muted">{barDetail(r)}</span>
                </span>
                <Icon name="chevronRight" size={17} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > FIRST && (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="mt-2 h-12 w-full rounded-control bg-tint font-semibold">
          {all ? 'Show less' : `See all ${rows.length}`}
        </button>
      )}
    </section>
  )
}
