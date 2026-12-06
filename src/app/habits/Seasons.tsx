import { useEffect, useRef, useState } from 'react'
import { DateField } from '../../components/Wheel'
import { Sheet } from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { Icon } from '../../icons'
import { addDays } from '../../domain/dates'
import { habitContext, seasonDayLabel } from '../../domain/habitMetrics'
import { RING_CIRCUMFERENCE, ringOffset, SEASON_LENGTHS, SEASON_NAME_MAX, SEASON_TEMPLATES, seasonDayNumber, seasonLength, seasonRange, seasonStatus, validateSeasonDraft, type SeasonTemplate } from '../../domain/habitsView'
import { habitPausedOn, isDone, isScheduled } from '../../domain/schedule'
import type { Data, DateKey, Season } from '../../domain/types'
import type { Store } from '../../state/store'
import { ConfirmSheet, HabitTile, newId, surface } from './ui'

/** The one creation path: a bottom sheet, opened by a template (prefilled) or the Custom pill (blank). */
function SeasonSheet({ open, onClose, template, data, store, today }: { open: boolean; onClose: () => void; template: SeasonTemplate | null; data: Data; store: Store; today: DateKey }) {
  const toast = useToast()
  const free = data.habits.filter((h) => !h.archivedAt && !habitPausedOn(h, today) && !h.seasonId).sort((a, b) => a.order - b.order)
  const [name, setName] = useState('')
  const [length, setLength] = useState(30)
  const [startsAt, setStartsAt] = useState<DateKey>(today)
  const [intention, setIntention] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const nameRef = useRef<HTMLInputElement>(null)
  const habitsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    setName(template?.name ?? ''); setLength(template?.days ?? 30); setStartsAt(today); setIntention('')
    setPicked(free.slice(0, 3).map((h) => h.id))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const lengths = SEASON_LENGTHS.includes(length) ? SEASON_LENGTHS : [...SEASON_LENGTHS, length].sort((a, b) => a - b)

  const start = async () => {
    const problem = validateSeasonDraft(name, picked)
    if (problem === 'name') { nameRef.current?.focus(); toast({ message: 'Give your season a name' }); return }
    if (problem === 'habits') { habitsRef.current?.querySelector<HTMLElement>('button')?.focus(); toast({ message: 'Pick at least one habit' }); return }
    const season: Season = { id: newId(), name: name.trim(), startsAt, endsAt: addDays(startsAt, length - 1), habitIds: picked, theme: template?.theme ?? 'fresh', ...(intention.trim() ? { intention: intention.trim() } : {}) }
    try {
      await store.saveSeasonWithHabits(season, picked, today)
      onClose()
      toast({ message: 'Season started', action: { label: 'Undo', onClick: () => { void store.discardSeason(season.id).catch(() => toast({ message: 'Couldn’t save. Try again.' })) } } })
    } catch (e) { toast({ message: e instanceof Error ? e.message : 'Couldn’t save. Try again.' }) }
  }

  return <Sheet open={open} onClose={onClose} title={template ? 'Start this season' : 'Custom season'} footer={<button type="button" onClick={() => void start()} className="h-12 w-full rounded-control bg-ink font-semibold text-on-ink">Start season</button>}>
    <div className="space-y-5 px-5 py-4">
      <div><label htmlFor="season-name" className="mb-2 block text-sm font-medium text-muted">Name</label>
        <input id="season-name" ref={nameRef} value={name} maxLength={SEASON_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="A season for focused work" className="h-12 w-full rounded-control bg-surface px-4 text-base outline-none" /></div>
      <div role="group" aria-label="Length"><p className="mb-2 text-sm font-medium text-muted">Length</p>
        <div className="flex flex-wrap gap-2">{lengths.map((n) => <button key={n} type="button" aria-pressed={length === n} onClick={() => setLength(n)} className={`h-10 rounded-[20px] px-4 text-[14px] font-medium ${length === n ? 'bg-ink text-on-ink' : 'bg-tint text-muted'}`}>{n} days</button>)}</div></div>
      <div><label htmlFor="season-start" className="mb-2 block text-sm font-medium text-muted">Starts</label><DateField id="season-start" label="Start date" value={startsAt} onChange={setStartsAt} /></div>
      <div role="group" aria-label="Habits in this season" ref={habitsRef}><p className="mb-2 text-sm font-medium text-muted">Habits in this season</p>
        {free.length ? <div className="flex flex-wrap gap-2">{free.map((h) => { const on = picked.includes(h.id); return <button key={h.id} type="button" aria-pressed={on} onClick={() => setPicked((v) => on ? v.filter((x) => x !== h.id) : [...v, h.id])} className={`h-10 max-w-full truncate rounded-[20px] px-4 text-[14px] font-medium ${on ? 'bg-ink text-on-ink' : 'bg-tint text-muted'}`}>{h.name}</button> })}</div>
          : <p className="rounded-card bg-surface p-4 text-sm text-muted">Every active habit already belongs to a Season. Create a habit first.</p>}
        {free.length > 0 && <p className="mt-2 text-xs text-muted">A habit can belong to one Season at a time.</p>}</div>
      <div><label htmlFor="season-intention" className="mb-2 block text-sm font-medium text-muted">Intention <span className="font-normal">(optional)</span></label>
        <textarea id="season-intention" value={intention} maxLength={180} rows={2} onChange={(e) => setIntention(e.target.value)} placeholder="What would make this period meaningful?" className="w-full resize-none rounded-control bg-surface p-3 text-sm leading-6 outline-none" /></div>
    </div>
  </Sheet>
}

function ActiveSeasonCard({ season, data, store, today, onOpen }: { season: Season; data: Data; store: Store; today: DateKey; onOpen: () => void }) {
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const ctx = habitContext(data)
  const day = seasonDayNumber(season, today)
  const total = seasonLength(season)
  const members = data.habits.filter((h) => h.seasonId === season.id && !h.archivedAt).sort((a, b) => a.order - b.order)
  const scheduled = members.filter((h) => isScheduled(h, today, ctx))
  const doneIds = new Set(scheduled.filter((h) => isDone(h, ctx.log(h.id, today), today)).map((h) => h.id))
  const end = async () => {
    setConfirm(false)
    try {
      const previous = await store.endSeason(season.id, today)
      toast({ message: 'Season ended', action: { label: 'Undo', onClick: () => { if (previous) void store.updateSeasonAndReconcile(previous, today).catch(() => toast({ message: 'Couldn’t save. Try again.' })) } } })
    } catch { toast({ message: 'Couldn’t save. Try again.' }) }
  }
  return <section aria-label={`Active season ${season.name}`} className={`${surface} p-5 shadow-[0_10px_30px_-14px_rgb(15_27_51/0.18)]`}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-sm text-muted">Active season</p>
        <h3 className="serif text-[26px] leading-[30px]">{season.name}</h3>
        <p className="mt-1 text-[13px] text-muted">Day {day} of {total} · {seasonRange(season)}</p></div>
      <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`Day ${day} of ${total}`} className="shrink-0">
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--tint)" strokeWidth="5" />
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" transform="rotate(-90 32 32)" strokeDasharray={RING_CIRCUMFERENCE} strokeDashoffset={ringOffset(day, total)} />
      </svg>
    </div>
    <p className="serif mt-4 text-[20px] leading-6">Today: {doneIds.size} of {scheduled.length} done</p>
    <ul className="mt-3 space-y-2">{members.map((h) => <li key={h.id} className="flex min-h-12 items-center gap-3 rounded-[16px] bg-tint px-3 py-2"><HabitTile habit={h} size="row" /><span className="min-w-0 flex-1 truncate text-[15px] font-medium">{h.name}</span>{doneIds.has(h.id) && <span className="text-[14px] font-medium text-accent-text">Done</span>}</li>)}</ul>
    <div className="mt-4 flex items-center gap-2">
      <button type="button" onClick={() => setConfirm(true)} className="h-11 rounded-full bg-tint px-5 text-[14px] font-medium">End season</button>
      <button type="button" onClick={onOpen} className="h-11 rounded-full px-4 text-[14px] font-medium text-accent-text">Details</button>
    </div>
    <ConfirmSheet open={confirm} title={`End “${season.name}”?`} body="The season stops now. Your habits and history stay as they are." cancel="Keep going" confirm="End season" danger onCancel={() => setConfirm(false)} onConfirm={() => void end()} />
  </section>
}

export function SeasonsView({ data, store, today, onOpenSeason }: { data: Data; store: Store; today: DateKey; onOpenSeason: (id: string) => void }) {
  const [sheet, setSheet] = useState<{ open: boolean; template: SeasonTemplate | null }>({ open: false, template: null })
  const by = (status: ReturnType<typeof seasonStatus>) => data.seasons.filter((s) => seasonStatus(s, today) === status)
  const active = by('active').sort((a, b) => b.startsAt.localeCompare(a.startsAt))
  const upcoming = by('upcoming').sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const past = by('past').sort((a, b) => b.endsAt.localeCompare(a.endsAt))
  const open = (template: SeasonTemplate | null) => setSheet({ open: true, template })
  const list = (title: string, seasons: Season[]) => seasons.length ? <section className="mt-7" key={title}><h2 className="serif mb-3 text-[20px] leading-6">{title}</h2>
    <ul className="space-y-2">{seasons.map((s) => <li key={s.id}><button type="button" onClick={() => onOpenSeason(s.id)} className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-[20px] bg-surface px-4 py-3 text-left">
      <span className="min-w-0"><span className="block truncate text-[16px] font-medium">{s.name}</span><span className="block text-[13px] text-muted">{seasonRange(s)} · {seasonDayLabel(s.startsAt, s.endsAt, today)}</span></span><Icon name="chevronRight" size={18} /></button></li>)}</ul></section> : null

  return <>
    {active.length > 0
      ? <div className="mt-4 space-y-3">{active.map((s) => <ActiveSeasonCard key={s.id} season={s} data={data} store={store} today={today} onOpen={() => onOpenSeason(s.id)} />)}</div>
      : <div className="mt-4">
        <div className="text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-[18px] bg-tint text-accent"><Icon name="calendar" size={26} /></span>
          <h2 className="serif mt-4 text-[24px] leading-7">{data.seasons.length ? 'No active season' : 'Start your first season'}</h2>
          <p className="mx-auto mt-2 max-w-[34ch] text-[15px] leading-[22px] text-muted">A season is a focused stretch for a chosen set of habits: a week, a month, any length that suits you.</p>
        </div>
        <h3 className="serif mb-3 mt-6 text-[20px] leading-6">Start from a template</h3>
        <ul className="space-y-2">{SEASON_TEMPLATES.map((t) => <li key={t.name}><button type="button" onClick={() => open(t)} className="flex w-full items-center justify-between gap-3 rounded-[20px] bg-surface px-4 py-3.5 text-left">
          <span className="min-w-0"><span className="block text-[16px]">{t.name}</span><span className="block text-[13px] text-muted">{t.blurb}</span></span>
          <span className="shrink-0 rounded-[10px] bg-tint px-2.5 py-1 text-[12px] font-semibold text-accent-text">{t.days} days</span></button></li>)}</ul>
      </div>}
    <div className="mt-5 flex justify-center"><button type="button" onClick={() => open(null)} className="h-11 rounded-full bg-tint px-5 text-[14px] font-medium">{active.length ? 'Start another season' : 'Custom season'}</button></div>
    {list('Coming up', upcoming)}{list('Past seasons', past)}
    <SeasonSheet open={sheet.open} template={sheet.template} onClose={() => setSheet((v) => ({ ...v, open: false }))} data={data} store={store} today={today} />
  </>
}
