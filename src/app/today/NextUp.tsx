import { m, useReducedMotion } from 'motion/react'
import { Icon } from '../../icons'
import { spring } from '../../motion/tokens'
import { formatReminder, orderRows, type Row } from '../../domain/today'
import { habitIcon, type RowApi } from './HabitRow'

const blockLabel = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', anytime: 'Anytime' } as const

/**
 * The nearest open habit that can be finished in one tap: a done/not-done habit, a count, or a timer.
 * Checklists are skipped (they need several taps) and stay in the list. Order matches the list below.
 */
export function pickNextUp(rows: Row[], timerHabitId?: string): Row | undefined {
  return orderRows(rows).find((r) => r.state === 'open' && r.habit.type !== 'checklist' && r.habit.id !== timerHabitId)
}

/** One calm card with the habit to do next and a single action. The same habit is left out of the list below. */
export function NextUpCard({ row, api }: { row: Row; api: RowApi }) {
  const reduced = useReducedMotion()
  const h = row.habit
  const value = row.log?.value ?? 0
  const when = formatReminder(h.reminder) ?? blockLabel[h.timeOfDay]
  const detail = h.type === 'count' ? `${value} of ${h.goal} so far` : h.type === 'timer' ? `${h.minutes} min` : null
  return (
    <m.section key={h.id} aria-label="Next up" layout="position"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: spring.soft }}
      className="mt-5 rounded-card bg-surface p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Next up</p>
      <div className="mt-3 flex items-center gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-[16px]"
          style={{ background: `hsl(${h.hue} 80% 55% / 0.14)`, color: `hsl(${h.hue} 60% var(--lightness))` }}>
          <Icon name={habitIcon(h.icon)} size={26} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="serif line-clamp-2 text-[24px] leading-[28px]">{h.name}</h2>
          <p className="mt-0.5 truncate text-sm text-muted">{[when, detail].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {h.type === 'done' && (
        <button type="button" onClick={() => api.toggle(h)} aria-label={`Mark ${h.name} done`}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-control bg-ink font-semibold text-on-ink active:scale-[0.98]">
          <Icon name="check" size={18} />Mark done
        </button>
      )}
      {h.type === 'count' && (
        <button type="button" onClick={() => api.setCount(h, value + 1)} aria-label={`Add one to ${h.name}`}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-control bg-ink font-semibold text-on-ink active:scale-[0.98]">
          <Icon name="plus" size={18} />Add one
        </button>
      )}
      {h.type === 'timer' && (
        <button type="button" onClick={() => api.start(h)} aria-label={`Start ${h.name}`}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-control bg-ink font-semibold text-on-ink active:scale-[0.98]">
          <Icon name="play" size={18} />Start
        </button>
      )}
    </m.section>
  )
}
