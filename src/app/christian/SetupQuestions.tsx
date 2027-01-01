import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import dawn from '../../assets/onboarding/dawn.webp'
import trailhead from '../../assets/onboarding/trailhead.webp'
import camp from '../../assets/onboarding/camp.webp'
import day from '../../assets/onboarding/day.webp'
import night from '../../assets/onboarding/night.webp'
import { Icon, type IconName } from '../../icons'
import { slideStep } from '../../motion/tokens'
import { buildFaithHabits, FAITH_HABITS } from '../../domain/christian'
import { toKey } from '../../domain/dates'
import type { Settings } from '../../domain/types'
import { turnOnReminders } from '../../lib/notifyAsk'
import type { Store } from '../../state/store'
import { newId } from '../habits/ui'

type Step = 'faith' | 'why' | 'habits' | 'reminders' | 'theme'

const ORDER: Step[] = ['faith', 'why', 'habits', 'reminders', 'theme']

/** One answer: an icon, what it is, and a line on what happens. */
function Choice({ icon, title, note, onClick, disabled, selected }: { icon: IconName; title: string; note?: string; onClick: () => void; disabled?: boolean; selected?: boolean }) {
  return (
    <button type="button" aria-label={title} disabled={disabled} onClick={onClick}
      className={`flex min-h-[68px] w-full items-center gap-4 rounded-[18px] bg-surface px-4 text-left ring-2 ring-inset transition active:scale-[.97] ${selected ? 'ring-[var(--accent)]' : 'ring-[var(--line)]'}`}>
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-accent"><Icon name={icon} size={22} /></span>
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{title}</span>{note && <span className="block text-[13px] leading-4 text-muted">{note}</span>}</span>
      <span aria-hidden="true" className="text-muted"><Icon name="chevronRight" size={18} /></span>
    </button>
  )
}

/** Three short questions after setup. With `onlyHabits` it is just the Christian habit list, for switching the mode on later. */
export interface FaithAnswer { christian: boolean; picked: string[] }

/** Inside setup it runs in two parts: `onFaith` asks about faith only; `faith` then asks the rest. */
export function SetupQuestions({ store, onDone, onlyHabits = false, onFaith, faith, onBack }: { store: Store; onDone: () => void | Promise<void>; onlyHabits?: boolean; onFaith?: (a: FaithAnswer) => void; faith?: FaithAnswer; onBack?: () => void }) {
  const [step, setStep] = useState<Step>(onlyHabits ? 'habits' : faith ? 'reminders' : 'faith')
  const [christian, setChristian] = useState(faith?.christian ?? onlyHabits)
  const [picked, setPicked] = useState<string[]>(() => faith?.picked ?? FAITH_HABITS.filter((h) => h.on).map((h) => h.id))
  const [time, setTime] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [hours, setHours] = useState(false)
  const [sky, setSky] = useState<Settings['theme']>('device')
  const [dir, setDir] = useState<1 | -1>(1)
  const reduced = useReducedMotion()
  const go = (next: Step) => { setDir(ORDER.indexOf(next) > ORDER.indexOf(step) ? 1 : -1); setStep(next) }

  const addHabits = () => {
    for (const h of buildFaithHabits(picked, store.getSnapshot().data.habits, toKey(new Date()), newId)) store.addHabit(h)
  }

  const finish = async (theme: Settings['theme']) => {
    setBusy(true)
    if (christian && !faith) addHabits()
    await store.updateSettings({
      christian, faithQuotes: christian, theme,
      sound: true, haptics: true, reward: 'full',
      quiet: store.getSnapshot().data.settings.quiet ?? { from: '22:00', to: '06:00' },
      ...(time ? { summaryTime: time } : {}),
    })
    await onDone()
    // Inside setup, faith habits go in after the starter habits are saved.
    if (christian && faith) addHabits()
  }

  /** Asked from the tap itself: browsers only show the permission box after one. */
  const remind = (t: string | null) => {
    setTime(t)
    if (t) void turnOnReminders(store).catch(() => {})
    else void store.updateSettings({ remindersOn: false })
    go('theme')
  }

  const questions = { faith: 'Are you a Christian?', why: 'Why confessions?', habits: 'Your walk, daily', reminders: 'Want reminders?', theme: 'Light or dark?' }
  const bodies = {
    faith: 'Christian mode adds daily confessions, faith habits and Bible verses. If you sign in, your choice syncs to your account.',
    why: 'A confession is saying aloud what God’s Word says about you.',
    habits: 'Tap to add or remove. Start small; you can change these later.',
    reminders: 'Pick when Telos sends your daily summary. Nothing arrives between 10 pm and 6 am.',
    theme: 'Sound, vibration and full rewards are on. Change any of it in You.',
  }
  const back: Partial<Record<Step, Step>> = onlyHabits ? {} : { why: 'faith', habits: 'why', reminders: christian ? 'habits' : 'faith', theme: 'reminders' }
  const answer = (yes: boolean) => { setChristian(yes); if (!yes && onFaith) onFaith({ christian: false, picked: [] }); else go(yes ? 'why' : 'reminders') }

  let content: ReactNode
  if (step === 'faith') content = <>
    <Choice icon="candle" title="Yes" note="Turn on Christian mode" onClick={() => answer(true)} />
    <Choice icon="target" title="No" note="Keep Telos as it is" onClick={() => answer(false)} />
    <Choice icon="moon" title="Prefer not to say" note="You can switch it on later" onClick={() => answer(false)} />
  </>
  else if (step === 'why') content = <>
    <p className="rounded-[18px] bg-surface p-4 text-[15px] leading-6">Joshua 1:8 urges us to keep the Word in our mouths and meditate on it day and night. Like any habit, it grows with daily practice. Start small, show up each day, and let it shape how you think and live.</p>
    <button type="button" className="btn btn-primary min-h-13 w-full" onClick={() => go('habits')}>Choose my habits</button>
  </>
  else if (step === 'habits') content = <>
    <div className="grid grid-cols-2 gap-2">
      {FAITH_HABITS.map((h) => {
        const on = picked.includes(h.id)
        return (
          <button key={h.id} type="button" role="checkbox" aria-checked={on} aria-label={h.name} onClick={() => setPicked((p) => on ? p.filter((x) => x !== h.id) : [...p, h.id])}
            className={`relative flex min-h-[92px] flex-col items-start justify-center gap-1 rounded-[16px] bg-surface p-3 text-left ring-2 ring-inset transition active:scale-[.96] ${on ? 'ring-[var(--accent)]' : 'ring-transparent'}`}>
            <span aria-hidden="true" className={on ? 'text-accent' : 'text-muted'}><Icon name={h.icon} size={24} /></span>
            <span className="text-sm font-semibold leading-[18px]">{h.name}</span>
            {(h.sunday || h.weekly) && <span className="text-xs text-muted">{h.sunday ? 'Sundays' : 'Weekly'}</span>}
            {on && <span aria-hidden="true" className="badge-pop absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-[var(--accent)] text-white"><Icon name="check" size={12} /></span>}
          </button>
        )
      })}
    </div>
    <div className="sticky bottom-0 -mx-5 bg-[var(--bg)] px-5 py-3">
      <button type="button" className="btn btn-primary min-h-13 w-full" onClick={() => {
        if (onFaith) { onFaith({ christian, picked }); return }
        if (!onlyHabits) { go('reminders'); return }
        addHabits(); void store.updateSettings({ christian: true, faithQuotes: true }); onDone()
      }}>{picked.length ? `Continue with ${picked.length}` : 'Continue without habits'}</button>
    </div>
  </>
  else if (step === 'reminders') content = <>
    <Choice icon="sunrise" title="Morning" note="7:00 am" onClick={() => remind('07:00')} />
    <Choice icon="sunset" title="Evening" note="8:00 pm" onClick={() => remind('20:00')} />
    <Choice icon="clock" title="Another time" note="Pick the hour that suits you" onClick={() => setHours((v) => !v)} />
    {hours && <div role="group" aria-label="Reminder time" className="grid grid-cols-4 gap-2">
      {Array.from({ length: 16 }, (_, i) => i + 6).map((h) => <button key={h} type="button" className="min-h-12 rounded-[14px] bg-surface text-sm font-semibold" onClick={() => remind(`${String(h).padStart(2, '0')}:00`)}>{h % 12 || 12} {h < 12 ? 'am' : 'pm'}</button>)}
    </div>}
    <Choice icon="moon" title="No reminders" note="Turn them on any time" onClick={() => remind(null)} />
  </>
  else content = <>
    <div className="grid grid-cols-2 gap-2">
      {([['light', 'Light', day], ['dark', 'Dark', night]] as const).map(([value, label, art]) => (
        <button key={value} type="button" aria-label={label} aria-pressed={sky === value} onClick={() => setSky(value)} className={`relative h-36 rounded-[18px] bg-cover bg-center ring-[3px] ring-inset transition active:scale-[.97] ${sky === value ? 'ring-[var(--gold)]' : 'ring-transparent'}`} style={{ backgroundImage: `url(${art})` }}>
          <span className="absolute bottom-2 left-2 rounded-full bg-black/65 px-3 py-1 text-sm font-semibold text-white">{label}</span>
        </button>
      ))}
    </div>
    <button type="button" aria-pressed={sky === 'device'} onClick={() => setSky('device')} className={`min-h-12 w-full rounded-[16px] bg-surface font-semibold ring-2 ring-inset ${sky === 'device' ? 'ring-[var(--accent)]' : 'ring-transparent'}`}>Follow my phone</button>
    <button type="button" disabled={busy} className="btn btn-primary min-h-13 w-full" onClick={() => void finish(sky)}>Start Telos</button>
  </>

  const steps: Step[] = ['faith', 'reminders', 'theme']
  const progress = (Math.max(0, steps.indexOf(step === 'habits' ? 'faith' : step)) + 1) / steps.length

  return (
    <div role="dialog" aria-modal="true" aria-label={questions[step]} className="fixed inset-0 z-[70] overflow-y-auto overflow-x-hidden bg-[var(--bg)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[240px] bg-cover bg-center" style={{ backgroundImage: `linear-gradient(rgb(6 12 26 / .25), transparent 40%, var(--bg) 96%), url(${step === 'habits' ? camp : step === 'reminders' ? trailhead : step === 'theme' ? (sky === 'light' ? day : night) : dawn})` }} />
      <div className="relative mx-auto flex min-h-full max-w-[480px] flex-col px-5 pb-[calc(var(--safe-b)+12px)] pt-[calc(var(--safe-t)+8px)]">
        <div className="flex min-h-12 items-center gap-3">
          {back[step] && !(faith && step === 'reminders') || onBack ? <button type="button" aria-label="Back" onClick={() => (back[step] && !(faith && step === 'reminders') ? go(back[step]!) : onBack!())} className="-ml-3 grid size-12 place-items-center text-white"><Icon name="chevronLeft" /></button> : <span className="w-9" />}
          {!onlyHabits && <div aria-hidden="true" className="h-1 flex-1 overflow-hidden rounded-full bg-white/35"><div className="h-full origin-left bg-[var(--gold)] transition-transform duration-500 ease-out" style={{ transform: `scaleX(${onFaith ? 0.25 : 0.6 + 0.4 * progress})` }} /></div>}
          <span className="w-9" />
        </div>
        <div className="h-[120px] shrink-0" />
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <m.div key={step} custom={dir} variants={slideStep(reduced)} initial="enter" animate="center" exit="exit" className="flex flex-col gap-3">
            <h1 className="serif text-[32px] leading-[36px]">{questions[step]}</h1>
            <p className="mb-1 text-sm leading-5 text-muted">{bodies[step]}</p>
            {content}
          </m.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
