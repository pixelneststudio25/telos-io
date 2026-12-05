import { useState } from 'react'
import { ConfirmSheet, SettingsGroup } from '../../components/settings'
import { GoalLine } from '../../components/GoalLine'
import { useToast } from '../../components/Toast'
import { Checkbox, DateField } from '../../components/Wheel'
import { addDays } from '../../domain/dates'
import type { DateKey, Settings } from '../../domain/types'
import type { Store } from '../../state/store'
import { fmtDate } from '../challenges/shared'
import { daysBetween, makePause, pauseStatus, resumePause } from './pause'

const btn = 'h-14 w-full rounded-control font-semibold'

/** What Pause does, in plain words. Shown on every state of the page. */
function WhatItDoes() {
  return (
    <SettingsGroup title="What Pause does">
      <ul className="grid gap-3 p-4 text-[15px] leading-6">
        <li>Pauses habit tracking only. Nothing is due while it is on, and nothing counts as missed.</li>
        <li>Your streaks keep their place.</li>
        <li>Season dates do not move. A Season still ends on its date.</li>
        <li>The clock on a running challenge freezes and picks up when Pause ends.</li>
      </ul>
    </SettingsGroup>
  )
}

function EndPicker({ from, to, onChange }: { from: DateKey; to?: DateKey; onChange: (to?: DateKey) => void }) {
  const open = !to
  return (
    <div className="grid gap-3">
      <label className="flex min-h-12 items-center gap-3 text-[15px] font-medium">
        <Checkbox checked={open} onChange={() => onChange(open ? addDays(from, 6) : undefined)} label="No end date" />No end date. I’ll resume myself.
      </label>
      {!open && <div><p className="mb-1 text-xs font-medium text-muted">Pause until (included)</p><DateField id="pause-end" label="Pause until" value={to!} min={from} onChange={onChange} /></div>}
    </div>
  )
}

export function PausePage({ store, pause, today }: { store: Store; pause: Settings['pause']; today: DateKey }) {
  const toast = useToast()
  const status = pauseStatus(pause, today)
  const [from, setFrom] = useState<DateKey>(today)
  const [to, setTo] = useState<DateKey | undefined>(undefined)
  const [confirmReplace, setConfirmReplace] = useState(false)

  const save = async (p: Settings['pause']) => { await store.updateSettings({ pause: p }) }
  const start = async () => {
    await save(makePause(from, to))
    toast({ message: from > today ? `Pause scheduled for ${fmtDate(from)}` : 'Pause is on. Nothing is due.' })
  }
  const resume = async () => {
    if (!pause) return
    await save(resumePause(pause, today))
    toast({ message: status === 'scheduled' ? 'Scheduled pause cancelled' : 'Pause ended. Habits are due again today.' })
  }

  if (status === 'active' || status === 'scheduled') {
    const p = pause!
    const held = status === 'active' ? daysBetween(p.from, today) : 0
    return (
      <div className="pb-8">
        <section className="rounded-card bg-surface p-5" data-testid="pause-status">
          <p className="text-xs font-semibold text-muted">{status === 'active' ? 'Pause is on' : 'Pause is scheduled'}</p>
          <p className="serif mt-1 text-[22px] leading-7">{status === 'scheduled' ? `Starts ${fmtDate(p.from)}` : `Since ${fmtDate(p.from)}`}{p.to ? `, until ${fmtDate(p.to)}` : ', no end date'}</p>
          {status === 'active' && <p className="mt-1 text-sm text-muted">{held} {held === 1 ? 'day' : 'days'} held so far. Your streaks are where you left them.</p>}
          <GoalLine value={status === 'active' ? 0.6 : 0} thick fill="var(--muted)" label="Held line" className="mt-4" />
        </section>
        <SettingsGroup title="End date">
          <div className="p-4"><EndPicker from={p.from} to={p.to} onChange={(t) => void save({ from: p.from, ...(t ? { to: t } : {}) })} /></div>
        </SettingsGroup>
        <div className="mt-6"><button type="button" onClick={() => void resume()} className={`${btn} bg-ink text-on-ink`}>{status === 'scheduled' ? 'Cancel scheduled pause' : 'Resume now'}</button></div>
        <WhatItDoes />
      </div>
    )
  }

  const hadEarlier = status === 'ended'
  return (
    <div className="pb-8">
      {hadEarlier && <p className="mb-4 rounded-card bg-tint p-4 text-sm leading-6" data-testid="pause-last">Last pause: {fmtDate(pause!.from)}{pause!.to ? ` to ${fmtDate(pause!.to)}` : ''}.</p>}
      <SettingsGroup title="Start a pause">
        <div className="grid gap-4 p-4">
          <div><p className="mb-1 text-xs font-medium text-muted">Starts</p><DateField id="pause-start" label="Pause starts" value={from} min={today} onChange={(v) => { setFrom(v); if (to && to < v) setTo(v) }} /></div>
          <EndPicker from={from} to={to} onChange={setTo} />
        </div>
      </SettingsGroup>
      <div className="mt-6">
        <button type="button" onClick={() => (hadEarlier ? setConfirmReplace(true) : void start())} className={`${btn} bg-ink text-on-ink`}>{from > today ? 'Schedule pause' : 'Start pause'}</button>
      </div>
      <WhatItDoes />
      <ConfirmSheet open={confirmReplace} onClose={() => setConfirmReplace(false)} title="Replace your last pause?" confirmLabel="Start new pause"
        body="Telos keeps one pause range. Starting a new one replaces the earlier dates, so those days count as ordinary days again. That can change streaks in that period."
        onConfirm={() => { setConfirmReplace(false); void start() }} />
    </div>
  )
}
