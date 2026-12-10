import { useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { ConfirmSheet } from '../../components/settings'
import { useToast } from '../../components/Toast'
import { archiveWarnings, bulkMessage, deletionImpact, movableSeasons, pauseChoices, type BulkAction } from '../../domain/bulk'
import type { Data, DateKey } from '../../domain/types'
import { haptic } from '../../lib/haptics'
import type { BulkResult, Store } from '../../state/store'
import { rangeLabel } from './ui'

/** How far the toast lifts so Undo sits above this bar. */
const BAR_LIFT = '68px'

const btn = 'min-h-12 flex-1 rounded-[14px] px-1 text-[14px] font-semibold disabled:opacity-40'

/**
 * Actions for the habits selected on the Habits tab, docked above the bottom nav.
 * Every action runs once for the whole selection, ends select mode, and offers one Undo.
 */
export function BulkBar({ data, store, today, selected, kind = 'active', onExit }: { data: Data; store: Store; today: DateKey; selected: string[]; kind?: 'active' | 'archived'; onExit: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [picking, setPicking] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    document.documentElement.style.setProperty('--lift', BAR_LIFT)
    return () => { document.documentElement.style.removeProperty('--lift') }
  }, [])

  const chosen = data.habits.filter((h) => selected.includes(h.id) && (kind === 'archived' ? !!h.archivedAt : !h.archivedAt))
  const { canPause, canResume } = pauseChoices(chosen, today)
  const none = chosen.length === 0
  const seasons = movableSeasons(data, today)

  const run = async (action: BulkAction, exec: () => Promise<BulkResult>, seasonName = '') => {
    setBusy(true)
    try {
      const r = await exec()
      const message = bulkMessage(action, r.changed.length, r.skipped, seasonName)
      if (!r.changed.length) { toast({ message }); return } // nothing happened: stay here so the selection can be adjusted
      haptic(data.settings.haptics)
      toast({ message, action: { label: 'Undo', onClick: () => { void r.undo().catch(() => toast({ message: 'Couldn’t undo that. Try again.' })) } } })
      onExit()
    } catch {
      toast({ message: 'Couldn’t save. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const del = async () => {
    setConfirmDelete(false)
    setBusy(true)
    try {
      const r = await store.deleteArchivedHabits(selected)
      if (!r.deleted.length) { toast({ message: 'Nothing was deleted.' }); return }
      haptic(data.settings.haptics)
      toast({ message: `Deleted ${r.deleted.length}${r.skipped.length ? `. ${r.skipped.length} could not be deleted.` : ''}` })
      onExit()
    } catch {
      toast({ message: 'Couldn’t delete. Try again.' })
    } finally {
      setBusy(false)
    }
  }
  const archive = () => { setConfirmArchive(false); void run('archive', () => store.archiveHabits(selected, today)) }
  const askArchive = () => {
    const w = archiveWarnings(selected, data, today)
    if (w.challenges.length || w.seasons.length) setConfirmArchive(true)
    else archive()
  }
  const moveTo = (seasonId: string, name: string) => { setPicking(false); void run('move', () => store.assignHabitsToSeason(selected, seasonId), name) }

  const w = confirmArchive ? archiveWarnings(selected, data, today) : { challenges: [], seasons: [] }
  const warningBody = [
    w.challenges.length ? `Running ${w.challenges.length === 1 ? 'challenge' : 'challenges'}: ${w.challenges.map((c) => c.name).join(', ')}. Archived habits leave it, and a challenge ends if it loses its last habit.` : '',
    w.seasons.length ? `${w.seasons.length === 1 ? 'Season' : 'Seasons'}: ${w.seasons.map((s) => s.name).join(', ')}.` : '',
    'History and notes are kept, and you can restore them from Archived habits.',
  ].filter(Boolean).join(' ')

  const impact = confirmDelete ? deletionImpact(selected, data) : { habits: 0, days: 0, notes: 0, finishedChallenges: 0 }
  const many = impact.habits !== 1
  const deleteTitle = impact.habits === 1 && chosen[0] ? `Delete “${chosen[0].name}” for good?` : `Delete ${impact.habits} habits for good?`
  const deleteBody = [
    `This removes ${impact.days} logged ${impact.days === 1 ? 'day' : 'days'}${impact.notes ? ` and ${impact.notes} ${impact.notes === 1 ? 'note' : 'notes'}` : ''} that belong to ${many ? 'them' : 'it'}.`,
    impact.finishedChallenges ? `Challenges you finished with ${many ? 'them' : 'it'} keep their result.` : '',
    'This can’t be undone. Only a backup you exported earlier can bring back what is deleted.',
  ].filter(Boolean).join(' ')

  if (kind === 'archived') return <>
    <div role="toolbar" aria-label="Actions for selected archived habits" className="fixed inset-x-0 bottom-[var(--bottom-space)] z-30 px-3 pb-2">
      <div className="mx-auto flex max-w-[480px] gap-1.5 rounded-[20px] bg-ink p-1.5 text-on-ink shadow-[var(--shadow-float)]">
        <button type="button" disabled={none || busy} onClick={() => setConfirmDelete(true)} className={btn}>Delete{chosen.length ? ` ${chosen.length}` : ''}</button>
      </div>
    </div>
    <ConfirmSheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title={deleteTitle} body={deleteBody} confirmLabel="Delete for good" onConfirm={() => { void del() }} danger busy={busy} />
  </>

  return <>
    <div role="toolbar" aria-label="Actions for selected habits" className="fixed inset-x-0 bottom-[var(--bottom-space)] z-30 px-3 pb-2">
      <div className="mx-auto flex max-w-[480px] gap-1.5 rounded-[20px] bg-ink p-1.5 text-on-ink shadow-[var(--shadow-float)]">
        {canPause && <button type="button" disabled={none || busy} onClick={() => { void run('pause', () => store.pauseHabits(selected, today)) }} className={btn}>Pause</button>}
        {canResume && <button type="button" disabled={none || busy} onClick={() => { void run('resume', () => store.resumeHabits(selected, today)) }} className={btn}>Resume</button>}
        <button type="button" aria-label="Move to Season" disabled={none || busy} onClick={() => setPicking(true)} className={btn}>Move</button>
        <button type="button" disabled={none || busy} onClick={askArchive} className={btn}>Archive</button>
      </div>
    </div>
    <ConfirmSheet open={confirmArchive} onClose={() => setConfirmArchive(false)} title={`Archive ${chosen.length} ${chosen.length === 1 ? 'habit' : 'habits'}?`} body={warningBody} confirmLabel="Archive" onConfirm={archive} danger busy={busy} />
    <Sheet open={picking} onClose={() => setPicking(false)} title="Move to Season" size="auto">
      <div className="px-5 pb-4">
        {seasons.length === 0
          ? <p className="text-[15px] leading-6 text-muted">There are no current or upcoming Seasons. Create one in the Seasons tab, then move habits into it.</p>
          : <ul className="space-y-2">{seasons.map((s) => <li key={s.id}>
            <button type="button" onClick={() => moveTo(s.id, s.name)} className="grid min-h-14 w-full gap-0.5 rounded-control bg-tint px-4 py-2.5 text-left">
              <span className="text-[16px] font-medium">{s.name}</span><span className="text-[13px] text-muted">{rangeLabel(s)}</span>
            </button>
          </li>)}</ul>}
        {seasons.length > 0 && <p className="mt-3 text-[13px] leading-5 text-muted">A habit can belong to one Season. Habits already in another Season stay where they are.</p>}
      </div>
    </Sheet>
  </>
}
