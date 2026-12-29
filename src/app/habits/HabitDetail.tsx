import { ConfessionList } from '../christian/ConfessionList'
import { usePhoto } from '../../lib/photo'
import { Button } from '../../components/Button'
import { useScrolled } from '../../hooks/useScroll'
import { useInnerScreen } from '../../components/inner'
import { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react'
import { useToast } from '../../components/Toast'
import { Sheet } from '../../components/Sheet'
import { Icon } from '../../icons'
import { habitContext, getHabitMetrics } from '../../domain/habitMetrics'
import { celebrationFor, dayState, formatKind, formatSchedule, MILESTONES, milestoneCaption, pauseFrom, reachedMilestones, reminderLine, resumeOn, runStart, totalDone, type DayState } from '../../domain/habitsView'
import { longestStreak, passedBest } from '../../domain/insights'
import { habitPausedOn, isDone, scheduledDay } from '../../domain/schedule'
import { currentStreak, weeklyStreak } from '../../domain/streak'
import type { Data, DateKey, Habit } from '../../domain/types'
import { haptic } from '../../lib/haptics'
import { playSound } from '../../lib/sound'
import type { Store } from '../../state/store'
import { DaySheet } from './DaySheet'
import { History } from './History'
import { Journal } from './Journal'
import { RestoreChoiceSheet } from './RestoreChoiceSheet'
import { ConfirmSheet, HabitTile, MenuButton, rangeLabel, Section, surface, type MenuItem } from './ui'

const dayWord = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

const RitualSheet = lazy(() => import('../christian/RitualSheet'))

export function HabitDetail({ habit, data, store, today, onBack, onEdit, celebrate, popBadge }: {
  habit: Habit; data: Data; store: Store; today: DateKey; onBack: () => void; onEdit: (habit: Habit) => void
  /** Returns true when a celebration took over from the toast. */
  celebrate: (habit: Habit, milestone: number, start: DateKey, newBest?: boolean) => boolean; popBadge: number | null
}) {
  usePhoto('trail')
  useInnerScreen()
  const [ritualOpen, setRitualOpen] = useState(false)
  const scrolled = useScrolled(8)
  const toast = useToast()
  const backRef = useRef<HTMLButtonElement>(null)
  const [archiveAsk, setArchiveAsk] = useState(false)
  const [unassignAsk, setUnassignAsk] = useState(false)
  const [restoreChoice, setRestoreChoice] = useState(false)
  const [day, setDay] = useState<DateKey | null>(null)
  useEffect(() => { backRef.current?.focus() }, [])

  const ctx = useMemo(() => habitContext(data), [data])
  const weekStart = data.settings.weekStart
  const weekly = !!habit.weeklyTarget
  const paused = habitPausedOn(habit, today)
  const archived = !!habit.archivedAt
  const metrics = useMemo(() => getHabitMetrics(habit, data, today), [habit, data, today])
  const current = !habit.trackStreak ? 0 : weekly ? weeklyStreak(habit, ctx, today, weekStart) : currentStreak(habit, ctx, today, weekStart)
  const best = weekly ? 0 : Math.max(longestStreak(habit, ctx, today), current)
  const total = useMemo(() => totalDone(habit, ctx, today), [habit, ctx, today])
  const notes = useMemo(() => data.habitNotes.filter((n) => n.habitId === habit.id && !n.deletedAt), [data.habitNotes, habit.id])
  const season = data.seasons.find((s) => s.id === habit.seasonId)
  const doneToday = isDone(habit, ctx.log(habit.id, today), today)
  const scheduledToday = scheduledDay(habit, today)
  const dayStateFor = (key: DateKey): DayState => dayState(habit, key, ctx, today)

  /** Run a change and, if it lifts the streak onto a milestone, celebrate. Returns true when the celebration took over from the toast. */
  const run = (change: () => void, delay = 0, undo?: () => void): boolean => {
    const read = () => { const d = store.getSnapshot().data; const h = d.habits.find((x) => x.id === habit.id) ?? habit; return { h, c: habitContext(d) } }
    const before = (() => { const { h, c } = read(); return weekly || !h.trackStreak ? 0 : currentStreak(h, c, today, weekStart) })()
    change()
    const { h, c } = read()
    const after = weekly || !h.trackStreak ? 0 : currentStreak(h, c, today, weekStart)
    const m = celebrationFor(before, after)
    const start = runStart(h, c, today, after)
    const newBest = after > before && passedBest(h, c, start, before, after)
    if (m === null) {
      if (!newBest) return false
      // A record on a day with no milestone: a toast with Undo, in place of "Marked done".
      const announce = () => {
        const st = store.getSnapshot().data.settings
        if (st.reward !== 'quiet') { haptic(st.haptics, 'success'); playSound(st.sound, 'milestone') }
        toast({ message: `New best streak: ${dayWord(after)}`, action: undo ? { label: 'Undo', onClick: undo } : undefined })
      }
      if (delay) setTimeout(announce, delay); else announce()
      return true
    }
    if (delay) { setTimeout(() => celebrate(h, m, start, newBest), delay); return true }
    return celebrate(h, m, start, newBest)
  }

  const primary = () => {
    if (paused) { const prev = habit.pauses; store.setHabitPauses(habit.id, resumeOn(habit, today)); toast({ message: 'Habit resumed', action: { label: 'Undo', onClick: () => store.setHabitPauses(habit.id, prev) } }); return }
    const prev = store.snapshotLog(habit, today)
    if (doneToday) {
      store.restoreLog(habit, today, undefined)
      toast({ message: 'Marked not done', action: { label: 'Undo', onClick: () => store.restoreLog(habit, today, prev) } })
      return
    }
    const shown = run(() => store.completeHabit(habit, today, Date.now()), 0, () => store.restoreLog(habit, today, prev))
    if (!shown) toast({ message: 'Marked done', action: { label: 'Undo', onClick: () => store.restoreLog(habit, today, prev) } })
  }

  const togglePause = () => {
    const prev = habit.pauses
    if (paused) { store.setHabitPauses(habit.id, resumeOn(habit, today)); toast({ message: 'Habit resumed', action: { label: 'Undo', onClick: () => store.setHabitPauses(habit.id, prev) } }) }
    else { store.setHabitPauses(habit.id, pauseFrom(habit, today)); toast({ message: 'Habit paused', action: { label: 'Undo', onClick: () => store.setHabitPauses(habit.id, prev) } }) }
  }

  const archive = async () => {
    setArchiveAsk(false)
    try {
      await store.archiveHabit(habit.id, today)
      onBack()
      toast({ message: `Archived “${habit.name}”`, action: { label: 'Undo', onClick: () => { void store.restoreHabit(habit.id, today).catch(() => toast({ message: 'Couldn’t restore that habit.' })) } } })
    } catch { toast({ message: 'Couldn’t save. Try again.' }) }
  }

  const restore = async () => {
    if (habit.archiveAtSeasonEnd && season && season.endsAt < today) { setRestoreChoice(true); return }
    try { await store.restoreHabit(habit.id, today); toast({ message: 'Habit restored' }); onBack() } catch { toast({ message: 'Couldn’t restore this habit.' }) }
  }

  const unassign = async () => {
    try { await store.unassignHabitFromSeason(habit.id); setUnassignAsk(false); toast({ message: 'Habit removed from this Season. Its history is unchanged.' }) }
    catch { toast({ message: 'Couldn’t remove this habit from the Season.' }) }
  }

  const menu: MenuItem[] = archived
    ? [{ label: 'Restore habit', onSelect: () => void restore() }]
    : [{ label: 'Edit habit', onSelect: () => onEdit(habit) }, { label: paused ? 'Resume habit' : 'Pause habit', onSelect: togglePause }, { label: 'Archive habit', danger: true, onSelect: () => setArchiveAsk(true) }]

  const unit = metrics.unit
  const threshold = unit === 'weeks' ? 2 : 3
  const unlock = Math.max(0, threshold - metrics.eligible)
  const streakText = !habit.trackStreak ? 'Off' : current ? (weekly ? `${current} ${current === 1 ? 'week' : 'weeks'}` : dayWord(current)) : (weekly ? '—' : dayWord(0))
  const reached = reachedMilestones(best)

  return <div>
    <header className="sticky top-0 z-[2] -mx-5 flex items-center justify-between gap-3 px-5 pb-1 pt-3">
      {/* Clear at the top of the page; once scrolled, a fade with no hard edge keeps the buttons readable. */}
      <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 -bottom-6 top-0 -z-10 bg-[linear-gradient(to_bottom,var(--bg)_55%,transparent)] transition-opacity duration-200 ${scrolled ? 'opacity-100' : 'opacity-0'}`} />
      <button ref={backRef} type="button" aria-label="Back to habits" onClick={onBack} className={`${scrolled ? '' : 'on-photo'} -ml-3 grid size-12 shrink-0 place-items-center text-ink`}><Icon name="chevronLeft" /></button>
      <MenuButton label="More actions" items={menu} />
    </header>
      <div className="on-photo mt-3 min-w-0">
        <h1 className="serif break-words text-[28px] leading-[34px]">{habit.name}</h1>
        {(archived || paused) && <p className="mt-1 text-[13px] text-muted">{archived ? 'Archived · history kept' : 'Paused'}</p>}
      </div>

    <section className="mt-4">
      <div className="flex items-center gap-4">
        <HabitTile habit={habit} size="detail" />
        <div className="on-photo min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[.06em] text-muted">{formatKind(habit)}</p>
          <p className="mt-0.5 text-[15px]">{formatSchedule(habit)}</p>
          <p className="text-[13px] text-muted">{reminderLine(habit)}</p>
        </div>
      </div>
      {!archived && (paused
        ? <Button onClick={primary} className="mt-4 w-full">Resume habit</Button>
        : !scheduledToday
          ? <Button disabled className="mt-4 w-full">Not scheduled today</Button>
          : <Button variant={doneToday ? 'secondary' : 'primary'} onClick={habit.ritual && !doneToday ? () => setRitualOpen(true) : primary} className="mt-4 w-full">{doneToday ? 'Done today · Undo' : habit.ritual === 'confessions' ? 'Say my confessions' : habit.ritual === 'gratitude' ? 'Write three things' : 'Mark today done'}</Button>)}
    </section>

    {habit.ritual === 'confessions' && !archived && <ConfessionList store={store} />}
    {ritualOpen && <Suspense fallback={null}><RitualSheet kind={habit.ritual!} date={today} store={store} onClose={() => setRitualOpen(false)} onDone={() => { setRitualOpen(false); primary() }} /></Suspense>}

    {(season || habit.intention || habit.cue) && <section className={`${surface} mt-4 space-y-3 p-4`}>
      {season && <div><p className="text-xs text-muted">Season</p><p className="mt-1 font-semibold">{season.name}</p><p className="text-sm text-muted">{rangeLabel(season)} · {habit.archiveAtSeasonEnd ? 'Archives at Season end' : 'Continues afterwards'}</p>{!archived && <button type="button" onClick={() => setUnassignAsk(true)} className="mt-1 min-h-11 text-sm font-semibold text-danger">Remove from Season</button>}</div>}
      {habit.intention && <div><p className="text-xs text-muted">Intention</p><p className="mt-1 text-sm">{habit.intention}</p></div>}
      {habit.cue && <div><p className="text-xs text-muted">After I…</p><p className="mt-1 text-sm">{habit.cue}</p></div>}
    </section>}

    <div className="mt-4 grid grid-cols-2 gap-2.5">
      {[
        { label: 'Current streak', value: streakText },
        { label: 'Best streak', value: weekly ? '—' : dayWord(best) },
        { label: 'Completion rate', value: metrics.completionRate === null ? '—' : `${metrics.completionRate}%`, help: metrics.completionRate === null ? `${unlock} more scheduled ${unit} to unlock` : 'Skipped and off days excluded' },
        { label: 'Total done', value: String(total) },
      ].map((s) => <div key={s.label} className="rounded-[20px] bg-surface px-4 py-3.5"><p className="text-[13px] text-muted">{s.label}</p><p className="serif text-[28px] leading-[34px] tabular-nums">{s.value}</p>{s.help && <p className="text-[12px] text-muted">{s.help}</p>}</div>)}
    </div>

    {!weekly && habit.trackStreak && <Section title="Milestones">
      <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 pt-1">{MILESTONES.map((n) => { const on = reached.includes(n); return <div key={n} role="img" aria-label={`${n} day streak, ${on ? 'reached' : 'locked'}`} className={`flex shrink-0 flex-col items-center ${popBadge === n ? 'badge-pop' : ''}`}>
        <span className={`relative z-10 grid size-[60px] place-content-center rounded-full border-4 text-center ${on ? 'border-[var(--gold)] text-[var(--on-gold)] bg-[linear-gradient(135deg,var(--gold-from),var(--gold-to))]' : 'border-[color-mix(in_srgb,var(--muted)_30%,transparent)] bg-surface text-muted'}`}><span className="serif text-[20px] leading-5">{n}</span><span className="text-[10px] leading-3">days</span></span>
        <span aria-hidden="true" className={`-mt-2 h-5 w-7 [clip-path:polygon(0_0,100%_0,100%_100%,50%_65%,0_100%)] ${on ? 'bg-[var(--gold-to)]' : 'bg-[color-mix(in_srgb,var(--muted)_30%,transparent)]'}`} />
      </div> })}</div>
      <p className="mt-3 text-sm text-muted">{milestoneCaption(best, current)}</p>
    </Section>}

    <Section title="History"><History habit={habit} ctx={ctx} today={today} weekStart={weekStart} onPick={(key) => { if (key >= habit.createdAt && key <= today) setDay(key) }} /></Section>
    <Section title="Journal"><Journal habit={habit} notes={notes} store={store} today={today} /></Section>

    <DaySheet habit={habit} dateKey={day} state={day ? dayStateFor(day) : 'open'} store={store} run={(change) => { run(change, 250) }} onClose={() => setDay(null)} />
    <ConfirmSheet open={archiveAsk} title={`Archive “${habit.name}”?`} body="It leaves Today and your lists. History and notes are kept, and you can restore it from Archived habits." cancel="Cancel" confirm="Archive" danger onCancel={() => setArchiveAsk(false)} onConfirm={() => void archive()} />
    <Sheet open={unassignAsk} onClose={() => setUnassignAsk(false)} title="Remove from this Season?" size="auto" footer={<div className="flex gap-2"><button type="button" onClick={() => setUnassignAsk(false)} className="h-12 flex-1 rounded-control bg-tint font-semibold">Keep Season</button><button type="button" onClick={() => void unassign()} className="h-12 flex-1 rounded-control bg-ink font-semibold text-on-ink">Remove</button></div>}>
      <p className="py-4 text-sm leading-6 text-muted">This disconnects the habit from {season?.name ?? 'the Season'} and clears its temporary end behavior. The habit, completions and journal entries are kept.</p>
    </Sheet>
    <RestoreChoiceSheet habit={habit} data={data} store={store} open={restoreChoice} onClose={() => setRestoreChoice(false)} onRestored={(message) => { toast({ message }); onBack() }} />
  </div>
}
