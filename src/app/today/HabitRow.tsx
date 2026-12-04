import { useEffect, useState } from 'react'
import { m } from 'motion/react'
import { CheckCircle } from '../../components/CheckCircle'
import { Collapsible } from '../../components/Collapsible'
import { DigitRoll } from '../../components/DigitRoll'
import { SwipeRow, type Side, type SwipeAction } from '../../components/SwipeRow'
import { Icon, iconNames, type IconName } from '../../icons'
import { ease, spring } from '../../motion/tokens'
import { clock, formatReminder, type Access, type Row } from '../../domain/today'
import type { Habit } from '../../domain/types'

export interface RowApi {
  toggle: (h: Habit) => void
  setCount: (h: Habit, v: number) => void
  toggleItem: (h: Habit, itemId: string) => void
  start: (h: Habit) => void
  pause: () => void
  finishTimer: (h: Habit) => void
  resetTimer: (h: Habit) => void
  skip: (h: Habit, on: boolean) => void
  shield: (h: Habit, on: boolean) => void
  edit: (h: Habit) => void
  tick: () => void
}

const blockLabel = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', anytime: 'Anytime' } as const
export const habitIcon = (name: string): IconName => ((iconNames as string[]).includes(name) ? (name as IconName) : 'sparkles')

function caption(row: Row): string {
  if (row.state === 'skipped') return 'Skipped today'
  if (row.state === 'shielded') return 'Shield used'
  if (row.state === 'rest') return 'Week complete'
  const h = row.habit
  const parts = [formatReminder(h.reminder) ?? blockLabel[h.timeOfDay]]
  if (row.week) parts.push(`${row.week.done} of ${row.week.target} this week`)
  if (row.streak >= 2) parts.push(`${row.streak}-${row.streakUnit} streak`)
  return parts.join(' · ')
}

export function HabitRow({ row, date, access, open, onOpen, api, seconds, running, isToday, shieldsLeft }: {
  row: Row; date: string; access: Access; open: Side | null; onOpen: (s: Side | null) => void; api: RowApi
  seconds: number; running: boolean; isToday: boolean; shieldsLeft: number
}) {
  const h = row.habit
  const locked = access !== 'editable'
  const done = row.state === 'done'
  const [expanded, setExpanded] = useState(false)
  // A finished checklist folds itself away just before the row sinks.
  useEffect(() => {
    if (!done || !expanded) return
    const t = setTimeout(() => setExpanded(false), 350)
    return () => clearTimeout(t)
  }, [done, expanded])

  const trailing: SwipeAction[] = [
    { label: row.state === 'skipped' ? 'Unskip' : 'Skip', icon: 'skip', tone: 'tint', onClick: () => api.skip(h, row.state !== 'skipped'), disabled: done },
    { label: row.state === 'shielded' ? 'Remove' : 'Shield', icon: 'shield', tone: 'accent', hint: row.state === 'shielded' ? undefined : `${shieldsLeft} left`,
      onClick: () => api.shield(h, row.state !== 'shielded'), disabled: done || (row.state !== 'shielded' && shieldsLeft === 0) },
  ]
  const leading: SwipeAction[] = [{ label: 'Edit', icon: 'pencil', tone: 'ink', onClick: () => api.edit(h) }]
  const dim = row.state !== 'open'
  const target = h.minutes * 60
  const remaining = Math.max(0, target - seconds)
  const timerDisplay = h.timerMode === 'stopwatch' ? seconds : remaining
  const timerLabel = h.timerMode === 'stopwatch' ? `${clock(seconds)} elapsed` : `${clock(remaining)} left`

  return (
    <m.li layout="position" layoutId={`${date}-${h.id}`} transition={{ layout: spring.soft }} className="mb-2 list-none" data-state={row.state}>
      <SwipeRow open={open} onOpenChange={onOpen} disabled={locked} leading={leading} trailing={trailing} onTick={api.tick}>
        <div className="has-[.cc:active]:scale-[0.98] transition-transform duration-150">
          <div className="flex min-h-16 items-center gap-3 px-3.5 py-2">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[14px]"
              style={{ background: `hsl(${h.hue} 80% 55% / 0.14)`, color: `hsl(${h.hue} 60% var(--lightness))` }}>
              <Icon name={habitIcon(h.icon)} size={22} />
            </span>
            {h.type === 'checklist' ? (
              <button type="button" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded} aria-controls={`items-${h.id}`}
                className="min-w-0 flex-1 py-1 text-left"><Title row={row} dim={dim} /><span className="sr-only">{row.checked.length} of {row.items.length} done</span></button>
            ) : <div className="min-w-0 flex-1 py-1 pr-1"><Title row={row} dim={dim} /></div>}

            {h.type === 'done' && <CheckCircle checked={done} disabled={locked} label={done ? `${h.name}, done. Mark not done` : `Mark ${h.name} done`} onToggle={() => api.toggle(h)} />}

            {h.type === 'count' && (
              <div className={`flex shrink-0 items-center rounded-full ${done ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent' : 'bg-tint'}`}>
                <button type="button" aria-label={`Remove one from ${h.name}`} disabled={locked || (row.log?.value ?? 0) === 0}
                  onClick={() => api.setCount(h, (row.log?.value ?? 0) - 1)} className="grid size-11 place-items-center pl-1 text-muted disabled:opacity-30"><Icon name="minus" size={18} /></button>
                <span className="min-w-[3.6rem] px-1 text-center text-[15px] tabular-nums font-semibold" aria-label={`${row.log?.value ?? 0} of ${h.goal}`}>
                  <DigitRoll value={row.log?.value ?? 0} /><span className="font-medium opacity-60">/{h.goal}</span>
                </span>
                <button type="button" aria-label={`Add one to ${h.name}`} disabled={locked} onClick={() => api.setCount(h, (row.log?.value ?? 0) + 1)}
                  className="grid size-11 place-items-center pr-1"><Icon name="plus" size={18} /></button>
              </div>
            )}

            {h.type === 'timer' && (done ? (
              <CheckCircle checked disabled={locked} label={`${h.name}, done. Reset timer`} onToggle={() => api.resetTimer(h)} />
            ) : running ? (
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={api.pause} aria-label={`Pause ${h.name}, ${timerLabel}`}
                  className="flex h-11 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[15px] font-semibold text-on-ink">
                  <Icon name="pause" size={16} /><span className="tabular-nums">{clock(timerDisplay)}</span>
                </button>
                {h.timerMode === 'stopwatch' && <button type="button" onClick={() => api.finishTimer(h)} className="h-11 rounded-full bg-ink px-3 text-sm font-semibold text-on-ink">Done</button>}
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={() => api.start(h)} disabled={locked || !isToday} aria-label={`Start ${h.name}`}
                  className="flex h-11 items-center gap-1.5 rounded-full bg-tint px-3.5 text-[15px] font-semibold disabled:opacity-40">
                  <Icon name="play" size={16} />{seconds > 0 ? (h.timerMode === 'stopwatch' ? `${Math.floor(seconds / 60)} min elapsed` : `${Math.ceil(remaining / 60)} min left`) : `${h.minutes} min`}
                </button>
                {h.timerMode === 'stopwatch' && seconds > 0 && <button type="button" onClick={() => api.finishTimer(h)} disabled={locked} className="h-11 rounded-full bg-ink px-3 text-sm font-semibold text-on-ink disabled:opacity-40">Done</button>}
              </div>
            ))}

            {h.type === 'checklist' && (
              <button type="button" onClick={() => setExpanded((e) => !e)} aria-hidden="true" tabIndex={-1}
                className={`flex h-11 shrink-0 items-center gap-1 rounded-full pl-3.5 pr-2.5 text-[15px] font-semibold ${done ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent' : 'bg-tint'}`}>
                <DigitRoll value={row.checked.length} /><span className="font-medium opacity-60">/{row.items.length}</span>
                <m.span animate={{ rotate: expanded ? 180 : 0 }} transition={spring.soft} className="grid"><Icon name="chevronDown" size={18} /></m.span>
              </button>
            )}
          </div>

          {h.type === 'checklist' && (
            <Collapsible open={expanded} id={`items-${h.id}`}>
              <ul className="px-3.5 pb-3">
                {row.items.map((i) => {
                  const on = row.checked.includes(i.id)
                  return (
                    <li key={i.id} className="list-none">
                      <button type="button" role="checkbox" aria-checked={on} disabled={locked} onClick={() => api.toggleItem(h, i.id)}
                        className="flex min-h-12 w-full items-center gap-3 rounded-control pl-1 text-left disabled:opacity-60">
                        <span className="relative grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors duration-150"
                          style={{ borderColor: on ? 'var(--accent)' : 'color-mix(in srgb, var(--ink) 24%, transparent)' }}>
                          <m.span className="absolute inset-0 rounded-full bg-accent" initial={false} animate={{ scale: on ? 1 : 0 }} transition={spring.snappy} />
                          <svg viewBox="0 0 24 24" className="relative size-3.5" fill="none" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <m.path d="M5 12.5l4.5 4.5L19 7" stroke="var(--on-ink)" initial={false} animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={{ duration: 0.15, ease: ease.out }} />
                          </svg>
                        </span>
                        <span className={`text-[15px] transition-colors duration-150 ${on ? 'text-muted' : ''}`}>{i.name}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Collapsible>
          )}
        </div>
      </SwipeRow>
    </m.li>
  )
}

function Title({ row, dim }: { row: Row; dim: boolean }) {
  return (
    <>
      {/* The goal line: a short line draws under the name when the habit is done. */}
      <span className="relative inline-block max-w-full align-top">
        <span className={`block line-clamp-2 text-[17px] font-medium leading-6 transition-colors duration-200 ${dim ? 'text-muted' : ''}`}>{row.habit.name}</span>
        <m.span aria-hidden="true" className="absolute -bottom-px left-0 h-[2px] w-full origin-left rounded-full bg-gold" initial={false}
          animate={{ scaleX: row.state === 'done' ? 1 : 0 }} transition={{ duration: 0.3, ease: ease.out }} />
      </span>
      <span className="block truncate text-sm leading-5 text-muted">{caption(row)}</span>
    </>
  )
}
