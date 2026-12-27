import { usePhoto } from '../../lib/photo'
import { useEffect, useState } from 'react'
import { Moment } from '../../components/Moment'
import { Sheet } from '../../components/Sheet'
import { Icon, type IconName } from '../../icons'
import { seasonDayCount, seasonDayLabel, seasonProgress } from '../../domain/habitMetrics'
import { seasonStatus } from '../../domain/habitsView'
import { reflectionFor, SEASON_PROMPT_ID } from '../../domain/reflectMoments'
import type { Data, Season } from '../../domain/types'
import { useReflect } from '../reflect/useReflect'
import type { Store } from '../../state/store'
import { rangeLabel, SubscreenHeading, surface, TODAY } from './ui'

/** Full page for one Season: progress, included habits, manage, end or remove, close-out. */
export function SeasonDetail({ season, data, store, onBack, onEdit, onCreateTemporary, onToast }: { season: Season; data: Data; store: Store; onBack: () => void; onEdit: (season: Season) => void; onCreateTemporary: (seasonId: string) => void; onToast: (message: string) => void }) {
  usePhoto('peak')
  const today = TODAY()
  const [closeout, setCloseout] = useState(false)
  const [cheered, setCheered] = useState<string | null>(null)
  const reflect = useReflect(store, data.reflections)
  const [confirmAction, setConfirmAction] = useState<'remove' | 'end' | null>(null)
  const status = seasonStatus(season, today)
  const totalDays = seasonDayCount(season.startsAt, season.endsAt)
  const progress = seasonProgress(season.id, data, today)
  const members = data.habits.filter((habit) => habit.seasonId === season.id).sort((a, b) => a.order - b.order)
  const currentDay = status === 'upcoming' ? 0 : status === 'past' ? totalDays : Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${season.startsAt}T12:00:00`).getTime()) / 86400000) + 1
  useEffect(() => { if (status === 'past' && !season.closeoutSeenAt) setCloseout(true) }, [status, season.closeoutSeenAt, season.id])
  const acknowledge = async () => {
    try { await store.acknowledgeSeasonCloseout(season.id, today); setCloseout(false); return true } catch { onToast('Couldn’t save this close-out yet.'); return false }
  }
  const reflectOn = async () => { if (await acknowledge()) reflect.ask(season.endsAt, SEASON_PROMPT_ID) }
  const applyConfirm = async () => {
    try {
      if (confirmAction === 'remove') await store.removeUpcomingSeason(season.id, today)
      if (confirmAction === 'end') await store.endSeason(season.id, today)
      onToast(confirmAction === 'remove' ? 'Upcoming Season removed' : 'Season ended today')
      setConfirmAction(null); onBack()
    } catch (error) { onToast(error instanceof Error ? error.message : 'Couldn’t update this Season.'); setConfirmAction(null) }
  }
  const progressPercent = status === 'upcoming' ? 0 : Math.round(Math.min(100, currentDay / totalDays * 100))
  return <div>
    <SubscreenHeading title={season.name} detail={rangeLabel(season)} onBack={onBack} action={<button type="button" onClick={() => onEdit(season)} className="min-h-12 px-2 text-sm font-semibold text-accent">Edit</button>} />
    <section className="overflow-hidden rounded-[28px] bg-ink p-5 text-on-ink">
      <p className="text-xs font-semibold uppercase tracking-[.14em] opacity-70">{status === 'past' ? 'Season complete' : status === 'upcoming' ? 'A new chapter is coming' : 'Your focus, in motion'}</p>
      <p className="serif mt-3 text-[34px] leading-10">{seasonDayLabel(season.startsAt, season.endsAt, today)}</p>
      <p className="mt-2 text-sm opacity-75">{rangeLabel(season)} · {totalDays} days</p>
      <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-accent" style={{ width: `${progressPercent}%` }} /></div>
      {season.intention && <p className="mt-5 text-sm leading-6 opacity-85">{season.intention}</p>}
    </section>
    <section className="mt-4 grid grid-cols-2 gap-3"><div className={`${surface} p-4`}><p className="text-xs text-muted">Habits</p><p className="serif mt-1 text-[27px] leading-8 tabular-nums">{members.length}</p></div><div className={`${surface} p-4`}><p className="text-xs text-muted">Completions</p><p className="serif mt-1 text-[27px] leading-8 tabular-nums">{progress.done}</p><p className="mt-1 text-[11px] text-muted">of {progress.scheduled} scheduled</p></div></section>
    <section className="mt-7"><div className="mb-3 flex items-center justify-between"><div><h2 className="serif text-[23px] leading-7">Included habits</h2><p className="mt-1 text-xs text-muted">{members.length} linked to this Season</p></div><button type="button" onClick={() => onEdit(season)} className="min-h-12 px-2 text-sm font-semibold text-accent">Manage</button></div>
      {members.length ? <div className="space-y-2">{members.map((habit) => <article key={habit.id} className={`${surface} flex items-center gap-3 p-3`}><span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-tint"><Icon name={habit.icon as IconName} size={20} /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{habit.name}</p><p className="mt-0.5 text-xs text-muted">{habit.archivedAt ? 'Archived · history kept' : habit.archiveAtSeasonEnd ? 'Temporary · archives after Season' : 'Continues after Season'}</p></div>{habit.archivedAt && <span className="rounded-full bg-tint px-2 py-1 text-[10px] text-muted">Archived</span>}</article>)}</div>
        : <div className={`${surface} px-5 py-6 text-center`}><p className="font-semibold">A Season takes shape with habits</p><p className="mt-1 text-sm text-muted">Attach habits that already matter, or create one just for this period.</p></div>}
    </section>
    {status !== 'past' && <div className="mt-5 grid gap-2"><button type="button" onClick={() => onEdit(season)} className="h-14 rounded-control bg-tint font-semibold">Add or manage existing habits</button><button type="button" onClick={() => onCreateTemporary(season.id)} className="h-14 rounded-control bg-ink font-semibold text-on-ink">Create a temporary habit</button></div>}
    {status === 'active' && <button type="button" onClick={() => setConfirmAction('end')} className="mt-5 min-h-12 w-full rounded-control bg-tint text-sm font-semibold">End Season today</button>}
    {status === 'upcoming' && <button type="button" onClick={() => setConfirmAction('remove')} className="mt-5 min-h-12 w-full rounded-control bg-tint text-sm font-semibold text-danger">Remove upcoming Season</button>}
    {closeout && data.settings.reward !== 'quiet' && cheered !== season.id && <Moment testId="season-moment" kind="season" level={data.settings.reward === 'full' ? 'cinematic' : 'full'} particles={data.settings.reward === 'full' ? 12 : 8}
      sound={data.settings.reward === 'full' && data.settings.sound} words={{ headline: 'Season complete', sub: season.name }} userName={data.settings.name.trim() || undefined} onClose={() => setCheered(season.id)} />}
    <Sheet open={closeout} onClose={() => void acknowledge()} title="Your Season is complete" size="auto" footer={<div className="grid gap-2"><button type="button" onClick={() => void acknowledge()} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Review my Season</button><button type="button" onClick={() => void reflectOn()} className="h-12 w-full font-semibold text-accent">{reflectionFor(data.reflections, season.endsAt, SEASON_PROMPT_ID) ? 'Edit your reflection' : 'Reflect on this Season'}</button></div>}>
      <div className="pb-5 pt-2"><div className="mx-auto grid size-16 place-items-center rounded-full bg-tint text-accent"><Icon name="check" size={30} /></div><h3 className="serif mt-4 text-center text-[26px] leading-8">{season.name}</h3><p className="mt-2 text-center text-sm leading-6 text-muted">You reached the end of this Season. Your habit history remains here, and temporary habits have been archived where appropriate.</p><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-control bg-tint p-3 text-center"><p className="serif text-2xl tabular-nums">{members.length}</p><p className="text-xs text-muted">Habits included</p></div><div className="rounded-control bg-tint p-3 text-center"><p className="serif text-2xl tabular-nums">{progress.done}</p><p className="text-xs text-muted">Completions</p></div></div><p className="mt-3 text-center text-xs text-muted">This is a Season close-out, not a badge award.</p></div>
    </Sheet>
    <Sheet open={!!confirmAction} onClose={() => setConfirmAction(null)} title={confirmAction === 'remove' ? 'Remove this Season?' : 'End this Season today?'} size="auto" footer={<div className="flex gap-2"><button type="button" onClick={() => setConfirmAction(null)} className="h-12 flex-1 rounded-control bg-tint font-semibold">Cancel</button><button type="button" onClick={() => void applyConfirm()} className="h-12 flex-1 rounded-control bg-ink font-semibold text-on-ink">{confirmAction === 'remove' ? 'Remove Season' : 'End today'}</button></div>}><p className="py-5 text-sm leading-6 text-muted">{confirmAction === 'remove' ? 'This removes only the upcoming Season. Its habits remain and are detached from it. Active and past Season history cannot be removed.' : 'The Season end date becomes today. Temporary habits will be archived after today, while ongoing habits remain active.'}</p></Sheet>
    {reflect.sheet}
  </div>
}
