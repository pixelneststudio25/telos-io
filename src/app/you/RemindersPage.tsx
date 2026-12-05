import { useCallback, useEffect, useState } from 'react'
import { SettingsGroup, SettingsRow } from '../../components/settings'
import { TimeSheet } from '../../components/TimeSheet'
import { Toggle } from '../../components/Toggle'
import type { Habit } from '../../domain/types'
import { DAY_NAMES, DEFAULT_QUIET, askPermission, deliveryLive, clock12, defaultReminder, permissionState, type Permission } from '../../lib/reminders'
import { useStore, type Store } from '../../state/store'
import { isIosBrowserTab } from './dataActions'

type Editing = { kind: 'habit'; id: string } | { kind: 'summary' } | { kind: 'quietFrom' } | { kind: 'quietTo' } | { kind: 'recap' } | null

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: () => void }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 px-4 py-1">
      <span className="min-w-0"><span className="block text-[16px] font-medium">{label}</span>{hint && <span className="block text-xs leading-5 text-muted">{hint}</span>}</span>
      <Toggle checked={checked} label={label} onChange={onChange} />
    </div>
  )
}

/** What the browser has said about notifications, in plain words, with the one thing to do next. */
export function StatusCard({ permission, onAsk }: { permission: Permission; onAsk: () => void }) {
  const copy = {
    unsupported: { title: 'Notifications are not available here', body: isIosBrowserTab() ? 'On iPhone, add Telos to your Home Screen first, then open it from there.' : 'This browser cannot show notifications.' },
    default: { title: 'Not asked yet', body: 'Telos will ask your browser for permission. You can change your mind at any time.' },
    granted: { title: 'Notifications are allowed', body: 'Your choices below decide what is sent and when.' },
    denied: { title: 'Notifications are blocked', body: 'Open your browser’s site settings for Telos, find Notifications and choose Allow. Then come back here.' },
  }[permission]
  return (
    <div role="status" data-testid="reminder-status" className="mt-7 rounded-card bg-surface p-4">
      <p className="font-semibold">{copy.title}</p>
      <p className="mt-1 text-sm leading-6 text-muted">{copy.body}</p>
      {!deliveryLive() && <p className="mt-2 text-sm leading-6 text-muted">Delivery switches on in the next update. Your choices are saved now.</p>}
      {permission === 'default' && <button type="button" onClick={onAsk} className="mt-3 h-12 w-full rounded-control bg-ink font-semibold text-on-ink">Allow notifications</button>}
    </div>
  )
}

export function RemindersPage({ store }: { store: Store }) {
  const { data } = useStore(store)
  const s = data.settings
  const [permission, setPermission] = useState<Permission>(() => permissionState())
  const [editing, setEditing] = useState<Editing>(null)
  const refresh = useCallback(() => setPermission(permissionState()), [])
  useEffect(() => {
    // The person may change the browser setting in another tab or screen and come back.
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh])

  const ask = async () => setPermission(await askPermission())
  const toggleMaster = async () => {
    const next = !s.remindersOn
    void store.updateSettings({ remindersOn: next })
    if (next && permission === 'default') await ask()
  }
  const setHabitReminder = (h: Habit, reminder: string | undefined) => {
    const { reminder: _old, ...rest } = h
    store.updateHabit(reminder ? { ...rest, reminder } : rest)
  }
  const habits = data.habits.filter((h) => !h.archivedAt)
  const quiet = s.quiet

  let sheet: { title: string; value: string; day?: number; withDay?: boolean; save: (t: string, d: number) => void } | null = null
  if (editing?.kind === 'habit') {
    const h = habits.find((x) => x.id === editing.id)
    if (h) sheet = { title: h.name, value: h.reminder ?? defaultReminder(h), save: (t) => setHabitReminder(h, t) }
  } else if (editing?.kind === 'summary') sheet = { title: 'Daily summary', value: s.summaryTime, save: (t) => void store.updateSettings({ summaryTime: t }) }
  else if (editing?.kind === 'quietFrom') sheet = { title: 'Quiet from', value: quiet?.from ?? DEFAULT_QUIET.from, save: (t) => void store.updateSettings({ quiet: { from: t, to: quiet?.to ?? DEFAULT_QUIET.to } }) }
  else if (editing?.kind === 'quietTo') sheet = { title: 'Quiet until', value: quiet?.to ?? DEFAULT_QUIET.to, save: (t) => void store.updateSettings({ quiet: { from: quiet?.from ?? DEFAULT_QUIET.from, to: t } }) }
  else if (editing?.kind === 'recap') sheet = { title: 'Weekly recap', value: s.recapTime, day: s.recapDay, withDay: true, save: (t, d) => void store.updateSettings({ recapTime: t, recapDay: d as 0 | 1 | 2 | 3 | 4 | 5 | 6 }) }

  return (
    <div className="pb-8">
      <StatusCard permission={permission} onAsk={ask} />

      <SettingsGroup footer={s.remindersOn ? undefined : 'Nothing is sent while this is off. Your times below stay saved.'}>
        <ToggleRow label="Reminders" checked={s.remindersOn} onChange={toggleMaster} />
      </SettingsGroup>

      <SettingsGroup title="Habits" footer={habits.length ? 'Each habit can have its own time.' : undefined}>
        {habits.length === 0 && <p className="px-4 py-4 text-sm text-muted">Habits you add will appear here.</p>}
        {habits.map((h) => (
          <div key={h.id}>
            <ToggleRow label={h.name} checked={!!h.reminder} onChange={() => setHabitReminder(h, h.reminder ? undefined : defaultReminder(h))} />
            {h.reminder && <div className="border-t border-[var(--line)]"><SettingsRow label="Reminder time" value={clock12(h.reminder)} onClick={() => setEditing({ kind: 'habit', id: h.id })} /></div>}
          </div>
        ))}
      </SettingsGroup>

      <SettingsGroup title="Daily summary" footer="One note a day with what is still open.">
        <SettingsRow label="Summary time" value={clock12(s.summaryTime)} onClick={() => setEditing({ kind: 'summary' })} />
      </SettingsGroup>

      <SettingsGroup title="Quiet hours" footer="Nothing is sent during these hours.">
        <ToggleRow label="Quiet hours" checked={!!quiet} onChange={() => void store.updateSettings({ quiet: quiet ? undefined : { ...DEFAULT_QUIET } })} />
        {quiet && <SettingsRow label="From" value={clock12(quiet.from)} onClick={() => setEditing({ kind: 'quietFrom' })} />}
        {quiet && <SettingsRow label="Until" value={clock12(quiet.to)} onClick={() => setEditing({ kind: 'quietTo' })} />}
      </SettingsGroup>

      <SettingsGroup title="Weekly recap" footer="A short note with your week, on the day and time you choose.">
        <SettingsRow label="Day and time" value={`${DAY_NAMES[s.recapDay]}, ${clock12(s.recapTime)}`} onClick={() => setEditing({ kind: 'recap' })} />
      </SettingsGroup>

      <SettingsGroup title="Timers" footer="Timers finish silently by default. This sends one alert if the app is closed when a timer ends.">
        <ToggleRow label="Timer alert" checked={s.timerAlert} onChange={() => void store.updateSettings({ timerAlert: !s.timerAlert })} />
      </SettingsGroup>

      <SettingsGroup title="Privacy" footer="Notifications say “a habit” instead of its name. Nothing else in the app changes.">
        <ToggleRow label="Hide habit names in notifications" checked={s.hideNames} onChange={() => void store.updateSettings({ hideNames: !s.hideNames })} />
      </SettingsGroup>

      <p className="mt-6 px-1 text-xs leading-5 text-muted">Vibration: Android vibrates with each notification. iPhone uses its system sound, because web pages cannot set vibration there.</p>

      {sheet && <TimeSheet open title={sheet.title} value={sheet.value} day={sheet.day} withDay={sheet.withDay} onClose={() => setEditing(null)} onSave={sheet.save} />}
    </div>
  )
}
