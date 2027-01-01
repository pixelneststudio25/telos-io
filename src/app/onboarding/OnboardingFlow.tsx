import { SetupQuestions, type FaithAnswer } from '../christian/SetupQuestions'
import { Spinner } from '../../components/Spinner'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { Sheet } from '../../components/Sheet'
import { ConfirmSheet } from '../../components/settings'
import { Logo } from '../../components/Logo'
import { useToast } from '../../components/Toast'
import { toKey } from '../../domain/dates'
import { AREAS, MAX_STARTERS, buildHabits, startersFor } from '../../domain/starters'
import type { Data, TimeOfDay } from '../../domain/types'
import { Icon, type IconName } from '../../icons'
import { haptic } from '../../lib/haptics'
import { useBackLayer } from '../../lib/backstack'
import { clearTour, startTour } from '../../lib/tour'
import { slideStep, spring } from '../../motion/tokens'
import { BackupError, summarize } from '../../state/backup'
import type { Store } from '../../state/store'
import { readBackupFile } from '../you/dataActions'
import { greetingWord } from '../Screens'
import { firstName } from '../you/NamePage'
import { ONBOARDING_COPY as C } from './copy'
import { GoogleButton, Stage, useClimb } from './visuals'
import { signInConfigured, useAccount } from '../../lib/account'
import {
  DRAFT_KEY, INTENTION_MAX, NAME_MAX, TIMES, emptyDraft, parseDraft, serializeDraft, setPickTime, stepNumbers, stepsFor,
  toStarterPicks, toggleArea, togglePick, type Draft, type FlowMode, type StepId,
} from './flow'

const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `h-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

/** Steps in their fixed order, so a move is sideways forward or back whatever the path taken. */
const ORDER: readonly StepId[] = ['welcome', 'areas', 'starters', 'name', 'intention', 'ready']
/** Starter rows rise one after another after the step has slid in, at most five staggered. */
const ROW_DELAY = 0.06

const TIME_ICONS: Record<TimeOfDay, IconName> = { morning: 'sunrise', afternoon: 'sun', evening: 'sunset', anytime: 'clock' }

/** The tick draws itself in. */
function Tick() {
  const reduced = useReducedMotion()
  return (
    <svg aria-hidden="true" data-testid="tick" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="badge-pop absolute right-2 top-2 rounded-full bg-[var(--accent)] p-[3px] text-white">
      <m.path d="M5 12.5l4.5 4.5L19 7" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25 }} />
    </svg>
  )
}

const primary = 'btn btn-primary min-h-13 w-full'

function loadDraft(mode: FlowMode, name: string, intention: string): { draft: Draft; step: StepId } {
  const first: StepId = mode === 'first' ? 'welcome' : 'areas'
  if (mode === 'first') {
    try { const saved = parseDraft(sessionStorage.getItem(DRAFT_KEY)); if (saved) return saved } catch { /* storage unavailable */ }
  }
  return { draft: { ...emptyDraft(), name, intention }, step: first }
}

/** Keeps one browser-history entry open while setup is past its first step, so the phone's Back goes a step back. */
function BackLayer({ onBack }: { onBack: () => void }) { useBackLayer(true, onBack); return null }

/**
 * Setup: Welcome, Areas, Starters, Name, Intention. Runs full screen, over everything.
 * mode "first" is the first run. mode "replay" starts at Areas, keeps the current name, and only ever adds habits.
 */
export function OnboardingFlow({ store, mode, onClose, revealed = true }: { store: Store; mode: FlowMode; onClose?: () => void; /** False while the splash still covers the app, so Welcome's goal line draws once it can be seen. */ revealed?: boolean }) {
  const toast = useToast()
  const reduced = useReducedMotion()
  const settings = store.getSnapshot().data.settings
  const [initial] = useState(() => loadDraft(mode, settings.name, settings.intention ?? ''))
  const [draft, setDraft] = useState<Draft>(initial.draft)
  const [step, setStep] = useState<StepId>(initial.step)
  const [dir, setDir] = useState<1 | -1>(1)
  const [layerKey, setLayerKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [typing, setTyping] = useState(false)
  const [tab, setTab] = useState('')
  const [error, setError] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  // Kept with the draft, so an interrupted setup doesn't forget the answer.
  const [faith, setFaith] = useState<FaithAnswer | null>(() => { try { return JSON.parse(sessionStorage.getItem('telos.setupFaith') ?? 'null') as FaithAnswer | null } catch { return null } })
  const [asking, setAsking] = useState<'faith' | 'finish' | null>(null)
  const [firstWins, setFirstWins] = useState<string[]>([])
  const [timeFor, setTimeFor] = useState<string | null>(null)
  // The header is whatever height the step leaves free. The step holds an empty slot; the mountain is sized to it.
  const [header, setHeader] = useState({ width: 360, height: 112 })
  const observer = useRef<ResizeObserver | null>(null)
  const slot = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    observer.current?.disconnect()
    const measure = () => { if (el.offsetHeight) setHeader({ width: el.parentElement!.parentElement!.offsetWidth + 40, height: el.offsetHeight }) }
    measure()
    if (typeof ResizeObserver !== 'undefined') { observer.current = new ResizeObserver(measure); observer.current.observe(el) }
  }, [])
  useEffect(() => () => observer.current?.disconnect(), [])
  const account = useAccount()
  const climb = useClimb()
  // A Google user's first name is filled in, without overwriting anything typed.
  useEffect(() => { if (account?.name) setDraft((d) => (d.name ? d : { ...d, name: firstName(account.name).slice(0, NAME_MAX) })) }, [account?.name])

  const steps = stepsFor(draft, mode)
  const idx = Math.max(0, steps.indexOf(step))
  const numbers = stepNumbers(steps, step)
  const stepRef = useRef({ idx, steps, step })
  stepRef.current = { idx, steps, step }

  useEffect(() => {
    if (mode !== 'first') return
    try { sessionStorage.setItem(DRAFT_KEY, serializeDraft(draft, step)) } catch { /* storage unavailable */ }
  }, [draft, step, mode])
  useEffect(() => { title.current?.focus() }, [step])

  const go = (s: StepId) => { setError(false); setTyping(false); setDir(ORDER.indexOf(s) >= ORDER.indexOf(stepRef.current.step) ? 1 : -1); setStep(s) }
  const next = () => {
    const { idx: i, steps: st } = stepRef.current
    // Faith is asked straight after the name, before any habits are picked.
    if (mode === 'first' && st[i] === 'name' && !faith) { setAsking('faith'); return }
    if (st[i + 1]) go(st[i + 1])
  }
  const askingRef = useRef(false)
  askingRef.current = !!asking
  const back = () => {
    if (askingRef.current) { setAsking(null); return }
    const { idx: i, steps: st } = stepRef.current
    if (i > 0) go(st[i - 1]); else if (mode === 'replay') onClose?.()
  }
  // The phone's Back button: one step back, and keep a history entry open while there is still a step to go back to.
  const systemBack = useCallback(() => { back(); if (stepRef.current.idx > 1) setLayerKey((k) => k + 1) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const clearDraft = () => { try { sessionStorage.removeItem(DRAFT_KEY); sessionStorage.removeItem('telos.setupFaith') } catch { /* storage unavailable */ } }
  const finish = async (withIntention: boolean, withName = true) => {
    setBusy(true); setError(false)
    // The app tour starts after a first-run setup only (not Replay setup, not a restore). Marked before saving, so the
    // shell sees it the moment setup is done, and taken back if the save fails.
    if (mode === 'first') {
      startTour()
    }
    const habits = buildHabits(toStarterPicks(draft), toKey(new Date()), newId)
    const ok = await store.completeOnboarding({ name: withName ? draft.name : '', intention: withIntention ? draft.intention : '', habits })
    // A first win ticked on the last screen is already ticked on Today.
    if (ok) for (const h of habits) if (firstWins.includes(h.name)) store.toggleDone(h, toKey(new Date()))
    setBusy(false)
    if (!ok) { if (mode === 'first') clearTour(); setError(true); return }
    clearDraft()
    if (mode === 'replay') { toast({ message: habits.length ? `Added ${habits.length} ${habits.length === 1 ? 'habit' : 'habits'}` : 'Nothing added' }); onClose?.() }
  }

  const questions = asking && (
    <SetupQuestions store={store} onBack={() => setAsking(null)} faith={asking === 'finish' ? faith ?? { christian: false, picked: [] } : undefined}
      onFaith={asking === 'faith' ? (a) => { setFaith(a); try { sessionStorage.setItem('telos.setupFaith', JSON.stringify(a)) } catch { /* storage unavailable */ } setAsking(null); go('areas') } : undefined}
      onDone={async () => { await finish(false); setAsking(null) }} />
  )

  // Restore from a backup (first run only).
  const fileInput = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Data | null>(null)
  const [restoreError, setRestoreError] = useState('')
  const [restoring, setRestoring] = useState(false)
  const pickFile = async (file: File | undefined) => {
    if (!file) return
    setRestoreError('')
    try { setPending(await readBackupFile(file, toKey(new Date()))) } catch (e) { setRestoreError(e instanceof BackupError ? e.message : 'Couldn’t read that file') }
    if (fileInput.current) fileInput.current.value = ''
  }
  const confirmRestore = async () => {
    if (!pending) return
    setRestoring(true)
    const previous = await store.restoreFromBackup(pending)
    setRestoring(false)
    setPending(null)
    if (!previous) { setRestoreError('Couldn’t restore that backup. Nothing was changed.'); return }
    await store.updateSettings({ onboarded: true })
    clearDraft()
  }
  const sum = pending ? summarize(pending) : null

  const setName = (name: string) => setDraft((d) => ({ ...d, name: name.slice(0, NAME_MAX) }))
  const setIntention = (intention: string) => setDraft((d) => ({ ...d, intention: intention.slice(0, INTENTION_MAX) }))

  /** A full-height column: header slot, heading, content, button. `fill` gives the spare height to the content instead of the header. */
  const shell = (h1: string, body: string, content: ReactNode, footer: ReactNode, fill = false) => (
    <div className="flex flex-1 flex-col">
      <main className={`flex flex-col ${fill || !typing ? 'flex-1' : ''}`}>
        <div ref={slot} data-testid="header-slot" className={typing ? 'h-[calc(var(--safe-t)+60px)] shrink-0' : fill ? 'h-[calc(var(--safe-t)+210px)] shrink-0' : 'min-h-[calc(var(--safe-t)+96px)] flex-1'} />
        <h1 ref={title} tabIndex={-1} className="serif text-[28px] leading-8" style={{ outline: 'none' }}>{h1}</h1>
        <p className="mt-1 text-sm leading-5 text-muted">{body}</p>
        <div className={`mt-3 ${fill ? 'flex flex-1 flex-col' : ''}`}>{content}</div>
      </main>
      <footer className="sticky bottom-0 -mx-5 mt-auto grid bg-[var(--bg)] px-5 pb-[calc(var(--safe-b)+12px)] pt-3">{footer}</footer>
    </div>
  )
  const field = { onFocus: () => setTyping(true), onBlur: () => setTyping(false) }
  const skip: Partial<Record<StepId, { text: string; label: string; run: () => void }>> = {
    areas: { text: C.areas.blank, label: C.areas.blank, run: () => { setDraft((d) => ({ ...d, areas: [], picks: [] })); go(mode === 'first' ? 'ready' : 'name') } },
    starters: { text: 'Skip', label: C.starters.skip, run: () => { setDraft((d) => ({ ...d, picks: [] })); next() } },
    name: { text: 'Skip', label: C.name.skip, run: () => { setName(''); next() } },
    intention: { text: 'Skip', label: C.intention.skip, run: () => { setIntention(''); next() } },
  }
  const tile = (on: boolean) => `relative flex h-full w-full flex-col items-start justify-center rounded-[14px] bg-surface p-2.5 text-left ring-2 ring-inset transition active:scale-[.96] ${on ? 'ring-[var(--accent)]' : 'ring-transparent'}`
  const buzz = (on: boolean) => { if (!on) haptic(settings.haptics) }
  const chosen = toStarterPicks(draft)

  let screen: ReactNode
  if (step === 'welcome') {
    screen = (
      <div className="relative -mx-5 flex flex-1 flex-col bg-[#0b1120] px-5 pb-[calc(var(--safe-b)+12px)] pt-[calc(var(--safe-t)+16px)] text-white">
        <div className="absolute inset-x-5 inset-y-0">{climb.sky}</div>
        <main className="relative flex min-h-[260px] flex-1 flex-col items-center justify-end pb-3 text-center [text-shadow:0_2px_12px_#000a]">
          <m.div layoutId={reduced ? undefined : 'telos-mark'} transition={reduced ? undefined : spring.soft} className="absolute top-0 grid justify-items-center"><Logo key={revealed ? 'drawn' : 'waiting'} height={56} drawLine /><p className="serif text-lg font-semibold">Telos</p></m.div>
          <h1 ref={title} tabIndex={-1} className="serif text-[30px] leading-[34px]" style={{ outline: 'none' }}>{C.welcome.title}</h1>
          <p className="mx-auto mt-2 max-w-[32ch] text-sm leading-5" aria-live="polite">{climb.all ? 'That’s how it starts.' : C.welcome.body}</p>
        </main>
        <div className="relative mb-2">{climb.ticks}</div>
        <div className="relative grid gap-2 text-white">
          <button type="button" className="h-14 w-full rounded-control bg-[linear-gradient(#edca70,#cf9f33)] font-bold text-[#14192a]" onClick={next}>{C.welcome.start}</button>
          {!account && <GoogleButton onProblem={setRestoreError} />}
          {!account && signInConfigured() && <p className="text-center text-sm">New or returning, one tap signs you in. No separate sign-up.</p>}
          {account && (
            <p role="status" className="rounded-control bg-white px-4 py-3 text-center text-sm text-[#14222b]">
              <span className="block break-all font-semibold">Signed in as {account.email || account.name}</span>
              Your account is ready. Saved habits appear by themselves; if you’re new, tap {C.welcome.start}.
            </p>
          )}
          <input ref={fileInput} type="file" accept=".json,application/json" aria-label="Backup file" className="sr-only" tabIndex={-1} onChange={(e) => void pickFile(e.target.files?.[0])} />
          <button type="button" className="h-12 w-full font-semibold" onClick={() => fileInput.current?.click()}>{C.welcome.restore}</button>
          <p className="text-center text-sm"><a className="underline" href="/privacy.html">Privacy policy</a> <span aria-hidden="true">|</span> <a className="underline" href="/terms.html">Terms</a></p>
          {restoreError && <p role="alert" className="text-center text-sm">{restoreError}</p>}
        </div>
      </div>
    )
  } else if (step === 'areas') {
    screen = shell(C.areas.title, C.areas.body,
      <div role="group" aria-label="Areas" className="grid flex-1 auto-rows-fr grid-cols-2 gap-2">
        {AREAS.map((a) => {
          const on = draft.areas.includes(a.id)
          return (
            <button key={a.id} type="button" role="checkbox" aria-checked={on} onClick={() => { buzz(on); setDraft((d) => toggleArea(d, a.id)) }} className={`${tile(on)} !grid min-h-[60px] grid-cols-[auto_minmax(0,1fr)] content-center gap-x-2 transition-transform last:col-span-2 active:scale-[0.96]`}>
              <span aria-hidden="true" className={`row-span-2 self-center transition-colors ${on ? 'text-accent' : 'text-muted'}`}><Icon name={startersFor(a.id)[0].icon} size={26} /></span>
              <span className="pr-4 text-sm font-semibold leading-[18px]">{a.title}</span>
              <span className="text-xs leading-4 text-muted">{a.line}</span>
              {on && <Tick />}
            </button>
          )
        })}
      </div>,
      <button type="button" className={primary} disabled={draft.areas.length === 0} onClick={next}>{C.areas.next}</button>, true)
  } else if (step === 'starters') {
    const full = draft.picks.length >= MAX_STARTERS
    const areas = AREAS.filter((a) => draft.areas.includes(a.id))
    const active = areas.find((a) => a.id === tab) ?? areas[0]
    screen = shell(C.starters.title, full ? C.starters.limit : `${draft.picks.length} of ${MAX_STARTERS} chosen`,
      <>
        {areas.length > 1 && (
          <div role="tablist" className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5">
            {areas.map((a) => {
              const count = startersFor(a.id).filter((x) => draft.picks.some((p) => p.id === x.id)).length
              const current = a.id === active?.id
              return (
                <button key={a.id} type="button" role="tab" aria-selected={current} aria-label={a.title} aria-description={count ? `${count} chosen` : undefined} onClick={() => setTab(a.id)} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold ${current ? 'bg-[var(--accent)] text-white' : 'bg-tint text-muted'}`}>
                  {a.title}
                  {count > 0 && <span aria-hidden="true" data-testid="tab-count" className={`grid size-5 place-items-center rounded-full text-xs ${current ? 'bg-white text-[#1d5570]' : 'bg-[var(--accent)] text-white'}`}>{count}</span>}
                </button>
              )
            })}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {active && startersFor(active.id).map((s) => {
            const on = draft.picks.some((p) => p.id === s.id)
            const blocked = full && !on
            return (
              <button key={s.id} type="button" role="checkbox" aria-checked={on} aria-disabled={blocked || undefined} onClick={() => { if (!blocked) { buzz(on); setDraft((d) => togglePick(d, s.id)) } }} className={`${tile(on)} min-h-[92px] transition-transform active:scale-[0.96] ${blocked ? 'opacity-45' : ''}`}>
                <span aria-hidden="true" className={`mb-1 transition-colors ${on ? 'text-accent' : 'text-muted'}`}><Icon name={s.icon} size={26} /></span>
                <span className="text-sm font-medium leading-[18px]">{s.name}</span>
                {on && <Tick />}
              </button>
            )
          })}
        </div>
      </>,
      <button type="button" className={primary} disabled={draft.picks.length === 0} onClick={next}>{C.starters.next}</button>)
  } else if (step === 'name') {
    const first = firstName(draft.name)
    const hello = greetingWord(new Date().getHours())
    screen = shell(C.name.title, C.name.body,
      <>
        <input {...field} aria-label={C.name.label} placeholder={C.name.label} value={draft.name} maxLength={NAME_MAX} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && draft.name.trim()) next() }}
          className="h-13 w-full rounded-control bg-surface px-4 text-[17px] outline-none ring-1 ring-[var(--line)] focus:ring-2 focus:ring-accent" />
        <div className="mt-3 flex items-center gap-3">
          <span aria-hidden="true" data-testid="avatar-preview" className="grid size-10 shrink-0 place-items-center rounded-full bg-ink font-medium text-on-ink">{(first[0] ?? 'T').toUpperCase()}</span>
          <p data-testid="greeting-preview" className="serif min-w-0 break-words text-[24px] leading-7">{first ? `${hello}, ${first}` : hello}</p>
        </div>
      </>,
      <button type="button" className={primary} disabled={!draft.name.trim()} onClick={next}>{C.name.next}</button>)
  } else if (step === 'intention') {
    screen = shell(C.intention.title, C.intention.body,
      <>
        <input {...field} aria-label={C.intention.label} placeholder={C.intention.label} value={draft.intention} maxLength={INTENTION_MAX} enterKeyHint="done"
          onChange={(e) => setIntention(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') next() }}
          className="h-13 w-full rounded-control bg-surface px-4 text-[17px] outline-none ring-1 ring-[var(--line)] focus:ring-2 focus:ring-accent" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          {C.intention.ideas.map((idea) => <button key={idea} type="button" aria-pressed={draft.intention === idea}
            // Keeps focus until the tap lands, so the header cannot grow and move the button from under the finger.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { setIntention(idea); (document.activeElement as HTMLElement | null)?.blur() }} className={`min-h-13 rounded-control px-3 text-sm font-medium ${draft.intention === idea ? 'bg-[var(--accent)] text-white' : 'bg-tint text-muted'}`}>{idea}</button>)}
        </div>
        {draft.intention.trim() && <p data-testid="intention-preview" className="serif mt-3 line-clamp-2 break-words text-center text-[20px] leading-7">{draft.intention}</p>}
      </>,
      <button type="button" className={primary} onClick={next}>{C.intention.next}</button>)
  } else {
    screen = shell(C.ready.title(firstName(draft.name)), chosen.length ? (firstWins.length ? 'First one done. That’s how it starts.' : 'Done one already? Tick it. Tap a time to change it.') : C.ready.empty,
      <>
        {draft.intention && <p className="serif mb-2 truncate text-lg leading-6">{draft.intention}</p>}
        {chosen.length > 0 && (
          <ul aria-label="Your day" className="relative grid gap-1 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-[var(--muted)] before:opacity-30">
            {TIMES.flatMap((time) => {
              const rows = chosen.filter((c) => c.timeOfDay === time)
              if (!rows.length) return []
              return [
                <m.li key={`time-${time}`} layout={reduced ? false : 'position'} transition={spring.soft} className="flex items-center gap-2 text-xs font-semibold leading-4 text-muted">
                  <span aria-hidden="true" className="relative size-[11px] rounded-full border-2 border-[var(--muted)] bg-[var(--bg)]" />
                  <span>{C.starters.times[time]}</span>
                </m.li>,
                ...rows.map(({ starter }) => (
                  <m.li key={starter.id} data-time={time} layout={reduced ? false : 'position'} className="ml-5 flex min-h-11 items-center gap-2 rounded-[14px] bg-surface pl-3"
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ ...spring.soft, delay: ROW_DELAY, layout: spring.soft }}>
                    <button type="button" role="checkbox" aria-checked={firstWins.includes(starter.name)} aria-label={`Done today: ${starter.name}`} onClick={() => { haptic(settings.haptics); setFirstWins((w) => (w.includes(starter.name) ? w.filter((x) => x !== starter.name) : [...w, starter.name])) }} className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full">
                      <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border-2 text-sm ${firstWins.includes(starter.name) ? 'border-[var(--gold)] bg-[var(--gold)] text-[#14192a]' : 'border-[var(--muted)]'}`}>{firstWins.includes(starter.name) ? '✓' : ''}</span>
                    </button>
                    <span aria-hidden="true" className="text-muted"><Icon name={starter.icon} size={18} /></span>
                    <span className="min-w-0 flex-1 text-[13px] font-medium leading-4">{starter.name}</span>
                    <button type="button" aria-haspopup="dialog" aria-label={`${C.starters.when} ${starter.name}: ${C.starters.times[time]}`} onClick={() => setTimeFor(starter.id)}
                      className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-tint px-3 text-[13px] font-semibold text-[var(--accent-text)]">
                      <Icon name={TIME_ICONS[time]} size={16} />{C.starters.times[time]}
                    </button>
                  </m.li>
                )),
              ]
            })}
          </ul>
        )}
        {error && (
          <div role="alert" className="mt-3 rounded-card bg-surface p-3">
            <p className="font-semibold">{C.error.title}</p>
            <p className="mt-1 text-sm text-muted">{C.error.body}</p>
          </div>
        )}
      </>,
      <button type="button" className={primary} disabled={busy} onClick={() => (mode === 'first' && !error ? setAsking('finish') : void finish(true))}>{busy ? <span role="status" className="inline-flex items-center gap-3"><Spinner size={22} />Starting…</span> : error ? C.error.retry : mode === 'first' ? C.ready.next : C.ready.finish}</button>)
  }

  const editing = chosen.find((c) => c.starter.id === timeFor)

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto overflow-x-hidden bg-[var(--bg)]">
      <div className="relative mx-auto flex min-h-full max-w-[480px] flex-col px-5">
        {step !== 'welcome' && (
          <>
            <Stage step={step} width={header.width} height={header.height} />
            <div className="absolute inset-x-2 top-[calc(var(--safe-t)+4px)] z-10 flex items-center gap-2">
              <button type="button" onClick={back} aria-label={idx > 0 ? 'Back' : 'Close'} className="grid size-12 place-items-center text-ink"><Icon name={idx > 0 ? 'chevronLeft' : 'close'} size={22} /></button>
              <div aria-hidden="true" className="h-0.5 flex-1 overflow-hidden rounded-full bg-[var(--line)]"><m.div data-testid="goal-fill" className="h-full origin-left bg-[var(--gold)]" initial={{ scaleX: 0.6 * (ORDER.indexOf(step) - 1) / (ORDER.length - 1) }} animate={{ scaleX: 0.6 * ORDER.indexOf(step) / (ORDER.length - 1) }} transition={reduced ? { duration: 0 } : spring.soft} /></div>
              {skip[step] ? <button type="button" aria-label={skip[step]!.label} onClick={skip[step]!.run} className="min-h-11 px-2 text-sm font-semibold text-ink">{skip[step]!.text}</button> : <span className="w-2" />}
            </div>
            {chosen.length > 0 && !typing && <p className="absolute left-16 top-[calc(var(--safe-t)+40px)] z-10 rounded-full bg-[var(--bg)]/85 px-3 py-0.5 text-xs font-semibold">{chosen.length} {chosen.length === 1 ? 'habit' : 'habits'} chosen</p>}
            <p className="sr-only" role="status" aria-live="polite">{numbers ? C.steps(numbers.n, numbers.total) : ''}</p>
          </>
        )}
        <AnimatePresence mode="popLayout" custom={dir} initial={false}>
          <m.div key={step} className="relative flex flex-1 flex-col" custom={dir} variants={slideStep(reduced)} initial="enter" animate="center" exit="exit">{screen}</m.div>
        </AnimatePresence>
      </div>
      {idx > 0 && <BackLayer key={layerKey} onBack={systemBack} />}
      <Sheet raised size="auto" open={!!editing && step === 'ready'} onClose={() => setTimeFor(null)} title={C.starters.when}>
        <p className="text-sm text-muted">{editing?.starter.name}</p>
        <div role="radiogroup" aria-label={C.starters.when} className="grid grid-cols-2 gap-2 pb-4 pt-3">
          {TIMES.map((t) => {
            const on = editing?.timeOfDay === t
            return (
              <button key={t} type="button" role="radio" aria-checked={on} onClick={() => { if (!editing) return; buzz(on); setDraft((d) => setPickTime(d, editing.starter.id, t)); setTimeFor(null) }}
                className={`flex h-20 flex-col items-center justify-center gap-1 rounded-[14px] bg-surface font-semibold ring-2 ring-inset ${on ? 'text-accent ring-[var(--accent)]' : 'ring-transparent'}`}>
                <Icon name={TIME_ICONS[t]} size={24} />{C.starters.times[t]}
              </button>
            )
          })}
        </div>
      </Sheet>
      {questions}
      <ConfirmSheet raised open={!!pending} onClose={() => setPending(null)} title="Import this backup?" confirmLabel="Import" busy={restoring} onConfirm={() => void confirmRestore()}
        body={sum ? `It has ${sum.habits} ${sum.habits === 1 ? 'habit' : 'habits'} and ${sum.days} ${sum.days === 1 ? 'day' : 'days'} of history. It replaces whatever is saved on this phone.` : ''} />
    </div>
  )
}
