import { BusyLabel, useBusy } from '../../components/Busy'
import { useCallback, useEffect, useState } from 'react'
import { SettingsGroup, SettingsRow } from '../../components/settings'
import { TimeSheet } from '../../components/TimeSheet'
import { Toggle } from '../../components/Toggle'
import type { Habit } from '../../domain/types'
import { DAY_NAMES, DEFAULT_QUIET, askPermission, deliveryLive, clock12, defaultReminder, permissionState, type Permission } from '../../lib/reminders'
import { isNative } from '../../lib/native'
import { readSound, writeSound, SOUNDS } from '../../lib/nativeSound'
import { refreshNativePermission } from '../../lib/reminders'
import { ReliableReminders } from './ReliableReminders'
import { NotifyAsk } from '../NotifyAsk'
import { useStore, type Store } from '../../state/store'
import { isIosBrowserTab } from './dataActions'
import { failureCopy, readPushStatus, sendTestNotification, type PushStatus, type TestResult } from '../../lib/pushDiagnostics'

type Editing = { kind: 'habit'; id: string } | { kind: 'summary' } | { kind: 'quietFrom' } | { kind: 'quietTo' } | { kind: 'task' } | { kind: 'recap' } | null

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: () => void }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 px-4 py-1">
      <span className="min-w-0"><span className="block text-[16px] font-medium">{label}</span>{hint && <span className="block text-xs leading-5 text-muted">{hint}</span>}</span>
      <Toggle checked={checked} label={label} onChange={onChange} />
    </div>
  )
}

/** What the browser has said about notifications, in plain words, with the one thing to do next. */
export function StatusCard({ permission, onAsk }: { permission: Permission; onAsk: () => unknown }) {
  const [asking, runAsk] = useBusy()
  const copy = {
    unsupported: { title: 'Notifications are not available here', body: isIosBrowserTab() ? 'On iPhone, add Telos to your Home Screen first, then open it from there.' : 'This browser cannot show notifications.' },
    default: { title: 'Not asked yet', body: 'Telos will ask for permission. You can change your mind at any time.' },
    granted: { title: 'Notifications are allowed', body: 'Your choices below decide what is sent and when.' },
    denied: { title: 'Notifications are blocked', body: isNative() ? 'Open your phone’s settings, then Apps, Telos, Notifications, and switch them on.' : 'Open your browser’s site settings for Telos, find Notifications and choose Allow. Then come back here.' },
  }[permission]
  return (
    <div role="status" data-testid="reminder-status" className="mt-7 rounded-card bg-surface p-4">
      <p className="font-semibold">{copy.title}</p>
      <p className="mt-1 text-sm leading-6 text-muted">{copy.body}</p>
      {!deliveryLive() && <p className="mt-2 text-sm leading-6 text-muted">Reminders aren’t being sent from here yet. Your choices are saved.</p>}
      {permission === 'default' && <button type="button" disabled={asking} aria-busy={asking} onClick={() => void runAsk(onAsk)} className="mt-3 h-12 w-full btn btn-primary"><BusyLabel busy={asking} working="Asking…">Allow notifications</BusyLabel></button>}
    </div>
  )
}

const ago = (at: number, now = Date.now()) => {
  const m = Math.max(0, Math.round((now - at) / 60000))
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

/** Plain facts about this phone's notification setup, and a button that sends one real test through the whole pipeline. */
export function Troubleshooting({ store, permission }: { store: Store; permission: Permission }) {
  const [status, setStatus] = useState<PushStatus | null>(null)
  const [busy, run] = useBusy()
  const [result, setResult] = useState<TestResult | null>(null)
  const load = useCallback(() => { void readPushStatus().then(setStatus) }, [])
  useEffect(load, [load, permission])

  const test = () => run(async () => {
    setResult(null)
    try { setResult(await sendTestNotification(store)) } finally { load() }
  })
  const yesNo = (v: boolean | null) => v === null ? 'Unknown' : v ? 'Yes' : 'No'
  const last = status?.last
  return (
    <SettingsGroup title="Troubleshooting" footer="Sends one real notification through the same route reminders use. Leave the app to see it appear.">
      <SettingsRow label="Notifications allowed" value={status ? (status.permission === 'granted' ? 'Yes' : status.permission === 'denied' ? 'Blocked' : 'Not yet') : '…'} />
      <SettingsRow label="Notification service set up" value={status ? yesNo(status.configured) : '…'} />
      <SettingsRow label="This phone registered" value={status ? yesNo(status.subscribed) : '…'} />
      <SettingsRow label="Last sync" value={last ? `${last.ok ? 'OK' : 'Failed'} · ${ago(last.at)}` : 'Not yet'} />
      <div className="px-4 py-3">
        <button type="button" onClick={test} disabled={busy} aria-busy={busy} className="h-12 w-full btn btn-primary"><BusyLabel busy={busy} working="Sending…">Send test notification</BusyLabel></button>
        <div role="status" aria-live="polite" className="mt-2 text-sm leading-6 text-muted">
          {result?.ok && 'Sent. It should arrive in a few seconds. If it does not, check Android’s notification settings for Telos.'}
          {result && !result.ok && <>{failureCopy[result.reason]}{result.detail ? <span className="block text-xs">{result.detail}</span> : null}</>}
        </div>
      </div>
    </SettingsGroup>
  )
}

export function RemindersPage({ store }: { store: Store }) {
  const { data } = useStore(store)
  const s = data.settings
  const [permission, setPermission] = useState<Permission>(() => permissionState())
  const [editing, setEditing] = useState<Editing>(null)
  const refresh = useCallback(() => {
    if (isNative()) void refreshNativePermission().then(setPermission)
    else setPermission(permissionState())
  }, [])
  const [sound, setSound] = useState(readSound)
  const [testing, runTest] = useBusy()
  useEffect(() => {
    refresh()
    // The person may change the browser setting in another tab or screen and come back.
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh])

  const [explaining, setExplaining] = useState(false)
  // In the Android app the reason is shown before Android asks.
  const ask = async () => { if (isNative()) setExplaining(true); else setPermission(await askPermission()) }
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
  else if (editing?.kind === 'task') sheet = { title: 'Morning reminder', value: s.taskTime ?? '08:00', save: (t) => void store.updateSettings({ taskTime: t as typeof s.summaryTime }) }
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

      <SettingsGroup title="Tasks" footer={isNative() ? 'For tasks with no time. Urgent tasks ring even in quiet hours.' : 'For tasks with no time. In a browser, task reminders can be late or missed. The Android app is more dependable.'}>
        <SettingsRow label="Morning reminder" value={clock12(s.taskTime ?? '08:00')} onClick={() => setEditing({ kind: 'task' })} />
      </SettingsGroup>

      <SettingsGroup title="Quiet hours" footer="Nothing is sent during these hours, except urgent tasks on Android.">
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

      {isNative() && <ReliableReminders />}
      {isNative() && <NotifyAsk open={explaining} store={store} onClose={() => { setExplaining(false); refresh() }} />}

      {isNative() ? (
        <SettingsGroup title="Sound" footer="Tap a sound to use it, then send a test to hear it.">
          {SOUNDS.map((x) => <SettingsRow key={x.id} label={x.label} value={sound === x.id ? '✓' : ''} onClick={() => { writeSound(x.id); setSound(x.id) }} />)}
          <div className="px-4 py-3"><button type="button" disabled={testing} aria-busy={testing} className="h-12 w-full btn btn-primary" onClick={() => void runTest(async () => { if (!(await (await import('../../lib/nativeReminders')).sendNativeTest())) await ask() })}><BusyLabel busy={testing} working="Sending…">Send test notification</BusyLabel></button></div>
        </SettingsGroup>
      ) : <Troubleshooting store={store} permission={permission} />}

      {!isNative() && <p className="mt-6 px-1 text-xs leading-5 text-muted">Vibration: Telos asks Android to vibrate with each notification, but your phone has the last word. Press and hold a Telos notification, open its settings and make sure Vibration is on. iPhone uses its system sound, because web pages cannot set vibration there.</p>}

      {sheet && <TimeSheet open title={sheet.title} value={sheet.value} day={sheet.day} withDay={sheet.withDay} onClose={() => setEditing(null)} onSave={sheet.save} />}
    </div>
  )
}
