import { memo, useEffect, useState } from 'react'
import { m, useReducedMotion } from 'motion/react'
import { CheckCircle } from '../../components/CheckCircle'
import { Collapsible } from '../../components/Collapsible'
import { DigitRoll } from '../../components/DigitRoll'
import { Sheet } from '../../components/Sheet'
import { Icon, iconNames, type IconName } from '../../icons'
import { ease, spring } from '../../motion/tokens'
import { clock, effectiveHour, formatReminder, isOverdue, snoozeHour, type Access, type Row } from '../../domain/today'
import type { Habit } from '../../domain/types'
import { GestureRow } from './GestureRow'

export interface RowApi {
  toggle: (h: Habit) => void
  /** Swipe right: finish the habit whatever its kind. */
  complete: (h: Habit) => void
  /** Swipe left or the menu: push the habit to `hour` today. */
  snooze: (h: Habit, hour: number) => void
  setCount: (h: Habit, v: number) => void
  toggleItem: (h: Habit, itemId: string) => void
  start: (h: Habit) => void
  pause: () => void
  finishTimer: (h: Habit) => void
  resetTimer: (h: Habit) => void
  skip: (h: Habit, on: boolean) => void
  shield: (h: Habit, on: boolean) => void
  edit: (h: Habit) => void
  /** Opens a habit that has its own screen. */
  open: (h: Habit) => void
  tick: () => void
}

export type RowVariant = 'normal' | 'hero' | 'compact'

const blockLabel = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', anytime: 'Anytime' } as const
export const habitIcon = (name: string): IconName => ((iconNames as string[]).includes(name) ? (name as IconName) : 'sparkles')
export const hourLabel = (hour: number) => `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`

function caption(row: Row): { text: string } {
  if (row.state === 'skipped') return { text: 'Skipped today' }
  if (row.state === 'shielded') return { text: 'Shield used' }
  if (row.state === 'rest') return { text: 'Week complete' }
  const h = row.habit
  const value = row.log?.value ?? 0
  const snoozed = row.log?.snoozedTo
  const parts: string[] = []
  if (h.type === 'count') parts.push(`${value} of ${h.goal}`)
  else if (h.type === 'checklist') parts.push(`${row.checked.length} of ${row.items.length}`)
  else if (h.type === 'timer') parts.push(`${h.minutes} min`)
  parts.push(snoozed !== undefined ? hourLabel(snoozed) : (formatReminder(h.reminder) ?? (h.type === 'done' ? blockLabel[h.timeOfDay] : '')))
  if (row.week) parts.push(`${row.week.done} of ${row.week.target} this week`)
  if (row.streak >= 2) parts.push(`${row.streak}-${row.streakUnit} streak`)
  return { text: parts.filter(Boolean).join(' · ') }
}

/** Thin bars under the caption: one per checklist item, or one per unit of a small count goal. */
function Segments({ row }: { row: Row }) {
  const h = row.habit
  const total = h.type === 'checklist' ? row.items.length : h.type === 'count' && h.goal <= 12 ? h.goal : 0
  if (total === 0 || row.state === 'done') return null
  const filled = h.type === 'checklist' ? row.checked.length : Math.min(total, row.log?.value ?? 0)
  return (
    <span aria-hidden="true" className="mt-1.5 flex max-w-[132px] gap-[3px]">
      {Array.from({ length: total }, (_, i) => <span key={i} className={`h-[3px] flex-1 rounded-full ${i < filled ? 'bg-accent' : 'bg-[color-mix(in_srgb,var(--muted)_30%,transparent)]'}`} />)}
    </span>
  )
}

export const HabitRow = memo(function HabitRow({ row, date, access, api, seconds, running, isToday, shieldsLeft, nowHour = 12, variant = 'normal', rise = false, tour = false }: {
  row: Row; date: string; access: Access; api: RowApi
  seconds: number; running: boolean; isToday: boolean; shieldsLeft: number
  nowHour?: number; variant?: RowVariant
  /** Rise in as part of a staggered list (the Done section opening). */
  rise?: boolean
  /** The app tour's "tap the circle" mark points at this row. */
  tour?: boolean
}) {
  const h = row.habit
  const reduced = useReducedMotion()
  const locked = access !== 'editable'
  const done = row.state === 'done'
  const open = row.state === 'open'
  const hero = variant === 'hero'
  const compact = variant === 'compact'
  const [expanded, setExpanded] = useState(false)
  const [menu, setMenu] = useState(false)
  // A finished checklist folds itself away just before the row sinks.
  useEffect(() => {
    if (!done || !expanded) return
    const t = setTimeout(() => setExpanded(false), 350)
    return () => clearTimeout(t)
  }, [done, expanded])

  const dim = !open
  const target = h.minutes * 60
  const remaining = Math.max(0, target - seconds)
  const timerDisplay = h.timerMode === 'stopwatch' ? seconds : remaining
  const timerLabel = h.timerMode === 'stopwatch' ? `${clock(seconds)} elapsed` : `${clock(remaining)} left`
  const overdue = isOverdue(row, nowHour, isToday)
  const canSnooze = open && isToday && snoozeHour(row, nowHour) > (effectiveHour(row) ?? -1)
  // Habits that open something can be tapped anywhere on the card.
  const tap = h.ritual ? () => api.open(h)
    : h.type === 'checklist' ? () => setExpanded((e) => !e)
    : h.type === 'timer' && !done && isToday ? (running ? api.pause : () => api.start(h))
    : undefined
  const act = (fn: () => void) => () => { setMenu(false); fn() }

  const tile = hero ? 'size-[52px] rounded-[18px] text-white' : 'size-10 rounded-[14px]'
  // Each habit shows its own colour, so Today is not one flat blue. Done and skipped rows fade to grey.
  const tileStyle = hero
    ? { background: `hsl(${h.hue} 62% 44%)` }
    : { background: dim ? 'var(--tint)' : `hsl(${h.hue} 68% 52% / 0.14)`, color: dim ? 'var(--muted)' : `hsl(${h.hue} 60% var(--lightness))` }
  const shell = hero
    ? 'min-h-[88px] gap-3 py-3.5 pl-4 pr-2'
    : compact ? 'min-h-[52px] gap-2 py-1 pl-4 pr-1.5' : 'min-h-16 gap-3 py-2.5 pl-3.5 pr-2'
  const nameCls = hero ? 'text-lg leading-6' : compact ? 'text-[15px] leading-6' : 'text-[17px] leading-6'

  const text = (
    <>
      {hero && <span className="block text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-accent-text">Up next</span>}
      <span className="relative inline-block max-w-full align-top">
        <span className={`block line-clamp-2 font-medium transition-colors duration-200 ${nameCls} ${dim ? 'text-muted' : ''}`}>{h.name}</span>
        {/* The goal line: a short gold line draws under the name when the habit is done. */}
        <m.span aria-hidden="true" className="absolute -bottom-px left-0 h-[2px] w-full origin-left rounded-full bg-gold" initial={false}
          animate={{ scaleX: done ? 1 : 0 }} transition={{ duration: 0.3, ease: ease.out }} />
      </span>
      {!compact && (
        <span className="block truncate text-[13px] leading-[18px] text-muted">
          {caption(row).text}{overdue && <span className="font-medium text-accent-text"> · Earlier today</span>}
        </span>
      )}
      {!compact && <Segments row={row} />}
    </>
  )

  return (
    <m.li layout="position" layoutId={`${date}-${h.id}`} transition={{ layout: spring.soft }} className="mb-2 list-none" data-state={row.state} data-habit={h.id} data-tour={tour ? 'complete' : undefined}
      variants={rise ? { hidden: reduced ? { opacity: 0 } : { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } } : undefined}>
      <GestureRow enabled={!locked} canComplete={open && !locked} canSnooze={canSnooze && !locked}
        onComplete={() => api.complete(h)} onSnooze={() => api.snooze(h, snoozeHour(row, nowHour))} onMenu={() => setMenu(true)}
        className={`relative overflow-hidden rounded-[20px] ${hero ? 'bg-[color-mix(in_srgb,var(--hc)_9%,var(--surface))] [box-shadow:inset_0_0_0_1px_color-mix(in_srgb,var(--hc)_32%,transparent)]' : 'bg-surface'}`}
        style={{ '--hc': `hsl(${h.hue} 62% 46%)` } as React.CSSProperties}>
        <div className="has-[.cc:active]:scale-[0.98] transition-transform duration-150">
          <div className={`flex items-center ${shell}`} onClick={(e) => {
            const button = (e.target as HTMLElement).closest('button')
            if (!locked && tap && (!button || button.dataset.main !== undefined)) tap()
          }}>
            {!compact && (
              <span aria-hidden="true" className={`grid shrink-0 place-items-center ${tile}`} style={tileStyle}>
                <Icon name={habitIcon(h.icon)} size={hero ? 26 : 22} />
              </span>
            )}
            {h.type === 'checklist' ? (
              <button type="button" data-main aria-expanded={expanded} aria-controls={`items-${h.id}`}
                className="min-w-0 flex-1 py-1 text-left">{text}<span className="sr-only">{row.checked.length} of {row.items.length} done</span></button>
            ) : tap && !locked ? <button type="button" data-main className="min-w-0 flex-1 rounded-control py-1 pr-1 text-left">{text}</button>
            : <div className="min-w-0 flex-1 py-1 pr-1">{text}</div>}

            {h.type === 'done' && <CheckCircle tone="ink" checked={done} disabled={locked} label={done ? `${h.name}, done. Mark not done` : `Mark ${h.name} done`} onToggle={() => api.toggle(h)} />}

            {h.type === 'count' && (
              <div data-no-swipe className={`flex h-11 shrink-0 items-center rounded-full ${done ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent' : 'bg-tint'}`}>
                <button type="button" aria-label={`Remove one from ${h.name}`} disabled={locked || (row.log?.value ?? 0) === 0}
                  onClick={() => api.setCount(h, (row.log?.value ?? 0) - 1)} className="grid size-11 place-items-center pl-1 text-muted disabled:opacity-30"><Icon name="minus" size={18} /></button>
                <span className="min-w-9 px-0.5 text-center text-sm font-medium tabular-nums" aria-label={`${row.log?.value ?? 0} of ${h.goal}`}>
                  <DigitRoll value={row.log?.value ?? 0} />
                </span>
                <button type="button" aria-label={`Add one to ${h.name}`} disabled={locked} onClick={() => api.setCount(h, (row.log?.value ?? 0) + 1)}
                  className="grid size-11 place-items-center pr-1"><Icon name="plus" size={18} /></button>
              </div>
            )}

            {h.type === 'timer' && (done ? (
              <CheckCircle tone="ink" checked disabled={locked} label={`${h.name}, done. Reset timer`} onToggle={() => api.resetTimer(h)} />
            ) : running ? (
              <div data-no-swipe className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={api.pause} aria-label={`Pause ${h.name}, ${timerLabel}`}
                  className="flex h-11 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[15px] font-semibold text-on-ink">
                  <Icon name="pause" size={16} /><span className="tabular-nums">{clock(timerDisplay)}</span>
                </button>
                {h.timerMode === 'stopwatch' && <button type="button" onClick={() => api.finishTimer(h)} className="h-11 rounded-full bg-ink px-3 text-sm font-semibold text-on-ink">Done</button>}
              </div>
            ) : (
              <div data-no-swipe className="flex shrink-0 items-center">
                {h.timerMode === 'stopwatch' && seconds > 0 && <button type="button" onClick={() => api.finishTimer(h)} disabled={locked} className="mr-1 h-11 rounded-full bg-ink px-3 text-sm font-semibold text-on-ink disabled:opacity-40">Done</button>}
                <button type="button" onClick={() => api.start(h)} disabled={locked || !isToday} aria-label={`Start ${h.name}`} className="-mr-0 grid size-11 place-items-center disabled:opacity-40">
                  <span className="grid size-8 place-items-center rounded-full bg-tint"><Icon name="play" size={16} /></span>
                </button>
              </div>
            ))}

            {h.type === 'checklist' && (
              <button type="button" onClick={() => setExpanded((e) => !e)} aria-hidden="true" tabIndex={-1} className="grid size-11 shrink-0 place-items-center">
                <span className={`grid size-8 place-items-center rounded-full ${done ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent' : 'bg-tint'}`}>
                  <m.span animate={{ rotate: expanded ? 180 : 0 }} transition={spring.soft} className="grid"><Icon name="chevronDown" size={18} /></m.span>
                </span>
              </button>
            )}

            {/* Keyboard and screen-reader route to the same menu a long press opens. */}
            {!locked && <button type="button" onClick={() => setMenu(true)} className="sr-only focus:not-sr-only focus:rounded-full focus:bg-tint focus:px-2 focus:py-1 focus:text-xs">More actions for {h.name}</button>}
          </div>

          {h.type === 'checklist' && (
            <Collapsible open={expanded} id={`items-${h.id}`}>
              <ul data-no-swipe className="pb-3 pl-[54px] pr-3.5">
                {row.items.map((i) => {
                  const on = row.checked.includes(i.id)
                  return (
                    <li key={i.id} className="list-none">
                      <button type="button" role="checkbox" aria-checked={on} disabled={locked} onClick={() => api.toggleItem(h, i.id)}
                        className="flex min-h-11 w-full items-center gap-3 rounded-control text-left disabled:opacity-60">
                        <span className="relative grid size-[22px] shrink-0 place-items-center rounded-full border-2 transition-colors duration-150"
                          style={{ borderColor: on ? 'var(--accent)' : 'color-mix(in srgb, var(--ink) 24%, transparent)' }}>
                          <m.span className="absolute inset-0 rounded-full bg-accent" initial={false} animate={{ scale: on ? 1 : 0 }} transition={spring.snappy} />
                          <svg viewBox="0 0 24 24" className="relative size-3.5" fill="none" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <m.path d="M5 12.5l4.5 4.5L19 7" stroke="var(--on-ink)" initial={false} animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={{ duration: 0.15, ease: ease.out }} />
                          </svg>
                        </span>
                        <span className={`text-[15px] transition-colors duration-150 ${on ? 'text-muted line-through' : ''}`}>{i.name}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Collapsible>
          )}
        </div>
      </GestureRow>

      <Sheet open={menu} onClose={() => setMenu(false)} title={h.name} size="auto">
        <div className="flex flex-col gap-2 pb-2">
          {canSnooze && <MenuItem icon="clock" label="Snooze 3 hours" hint={hourLabel(snoozeHour(row, nowHour))} onClick={act(() => api.snooze(h, snoozeHour(row, nowHour)))} />}
          <MenuItem icon="skip" label={row.state === 'skipped' ? 'Unskip' : 'Skip'} disabled={done} onClick={act(() => api.skip(h, row.state !== 'skipped'))} />
          <MenuItem icon="shield" label={row.state === 'shielded' ? 'Remove shield' : 'Shield'} hint={row.state === 'shielded' ? undefined : `${shieldsLeft} left`}
            disabled={done || (row.state !== 'shielded' && shieldsLeft === 0)} onClick={act(() => api.shield(h, row.state !== 'shielded'))} />
          <MenuItem icon="pencil" label="Edit" onClick={act(() => api.edit(h))} />
        </div>
      </Sheet>
    </m.li>
  )
})

function MenuItem({ icon, label, hint, disabled, onClick }: { icon: IconName; label: string; hint?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-label={hint ? `${label}, ${hint}` : label}
      className="flex min-h-12 items-center gap-3 rounded-control bg-tint px-4 text-left text-[15px] font-medium disabled:opacity-40">
      <Icon name={icon} size={20} /><span className="flex-1">{label}</span>{hint && <span className="text-sm font-normal text-muted" aria-hidden="true">{hint}</span>}
    </button>
  )
}
