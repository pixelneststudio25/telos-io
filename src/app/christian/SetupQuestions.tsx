import { useState, type ReactNode } from 'react'
import { buildFaithHabits, FAITH_HABITS } from '../../domain/christian'
import { toKey } from '../../domain/dates'
import type { Settings } from '../../domain/types'
import { turnOnReminders } from '../../lib/notifyAsk'
import type { Store } from '../../state/store'
import { newId } from '../habits/ui'

type Step = 'faith' | 'habits' | 'reminders' | 'theme'

const choice = 'min-h-14 w-full rounded-control bg-surface px-4 text-left font-semibold ring-1 ring-[var(--line)] active:scale-[.98] disabled:opacity-40'

/** Three short questions after setup. With `onlyHabits` it is just the Christian habit list, for switching the mode on later. */
export function SetupQuestions({ store, onDone, onlyHabits = false }: { store: Store; onDone: () => void; onlyHabits?: boolean }) {
  const [step, setStep] = useState<Step>(onlyHabits ? 'habits' : 'faith')
  const [christian, setChristian] = useState(onlyHabits)
  const [picked, setPicked] = useState<string[]>(() => FAITH_HABITS.filter((h) => h.on).map((h) => h.id))
  const [time, setTime] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const addHabits = () => {
    for (const h of buildFaithHabits(picked, store.getSnapshot().data.habits, toKey(new Date()), newId)) store.addHabit(h)
  }

  const finish = async (theme: Settings['theme']) => {
    setBusy(true)
    if (christian) addHabits()
    await store.updateSettings({
      christian, faithQuotes: christian, theme,
      sound: true, haptics: true, reward: 'full',
      quiet: store.getSnapshot().data.settings.quiet ?? { from: '22:00', to: '06:00' },
      ...(time ? { summaryTime: time } : {}),
    })
    onDone()
  }

  /** Asked from the tap itself: browsers only show the permission box after one. */
  const remind = (t: string | null) => {
    setTime(t)
    if (t) void turnOnReminders(store).catch(() => {})
    else void store.updateSettings({ remindersOn: false })
    setStep('theme')
  }

  const page = (title: string, body: string, content: ReactNode) => (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[70] overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto flex min-h-full max-w-[480px] flex-col justify-center gap-3 px-5 pb-[calc(var(--safe-b)+20px)] pt-[calc(var(--safe-t)+20px)]">
        <h1 className="serif text-[30px] leading-[34px]">{title}</h1>
        <p className="mb-2 text-sm leading-5 text-muted">{body}</p>
        {content}
      </div>
    </div>
  )

  if (step === 'faith') return page('Are you a Christian?', 'Christian mode adds daily confessions, faith habits and Bible verses. If you sign in, your choice syncs to your account.', <>
    <button type="button" className={choice} onClick={() => { setChristian(true); setStep('habits') }}>Yes</button>
    <button type="button" className={choice} onClick={() => { setChristian(false); setStep('reminders') }}>No</button>
    <button type="button" className={choice} onClick={() => { setChristian(false); setStep('reminders') }}>Prefer not to say</button>
  </>)

  if (step === 'habits') return page('Your walk, daily', 'Untick anything that is too much for now. You can change these later.', <>
    <ul className="grid gap-2">
      {FAITH_HABITS.map((h) => (
        <li key={h.id}><label className="flex min-h-13 items-center justify-between gap-3 rounded-control bg-surface px-4">
          <span className="font-medium">{h.name}{(h.sunday || h.weekly) && <span className="ml-2 text-xs text-muted">{h.sunday ? 'Sundays' : 'Weekly'}</span>}</span>
          <input type="checkbox" className="size-6 shrink-0 accent-[var(--accent)]" checked={picked.includes(h.id)}
            onChange={() => setPicked((p) => p.includes(h.id) ? p.filter((x) => x !== h.id) : [...p, h.id])} />
        </label></li>
      ))}
    </ul>
    <button type="button" className="btn btn-primary sticky bottom-3 min-h-13 w-full" onClick={() => {
      if (!onlyHabits) { setStep('reminders'); return }
      addHabits(); void store.updateSettings({ christian: true, faithQuotes: true }); onDone()
    }}>Continue</button>
  </>)

  if (step === 'reminders') return page('Want reminders?', 'Pick when Telos sends your daily summary. Nothing arrives between 10 pm and 6 am.', <>
    <button type="button" className={choice} onClick={() => remind('07:00')}>Morning, 7:00 am</button>
    <button type="button" className={choice} onClick={() => remind('20:00')}>Evening, 8:00 pm</button>
    <button type="button" className={choice} onClick={() => remind(null)}>No reminders</button>
  </>)

  return page('Light or dark?', 'Sound, vibration and full rewards are on. Change any of it in You.', <>
    {([['device', 'Follow my phone'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([v, label]) => (
      <button key={v} type="button" disabled={busy} className={choice} onClick={() => void finish(v)}>{label}</button>
    ))}
  </>)
}
