import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { ConfirmSheet } from '../../components/settings'
import { Logo } from '../../components/Logo'
import { useToast } from '../../components/Toast'
import { toKey } from '../../domain/dates'
import { AREAS, MAX_STARTERS, buildHabits, startersFor, type Starter } from '../../domain/starters'
import type { Data } from '../../domain/types'
import { HABIT_PALETTE } from '../../domain/palette'
import { Icon } from '../../icons'
import { useBackLayer } from '../../lib/backstack'
import { clearTour, startTour } from '../../lib/tour'
import { duration, slideStep, spring, stagger } from '../../motion/tokens'
import { BackupError, summarize } from '../../state/backup'
import type { Store } from '../../state/store'
import { readBackupFile } from '../you/dataActions'
import { greetingWord } from '../Screens'
import { firstName } from '../you/NamePage'
import { ONBOARDING_COPY as C } from './copy'
import { Band, GoogleButton, WelcomeSky } from './visuals'
import { useAccount } from '../../lib/account'
import {
  DRAFT_KEY, INTENTION_MAX, NAME_MAX, TIMES, emptyDraft, parseDraft, serializeDraft, setPickTime, stepNumbers, stepsFor,
  toStarterPicks, toggleArea, togglePick, type Draft, type FlowMode, type StepId,
} from './flow'

const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `h-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

/** Steps in their fixed order, so a move is sideways forward or back whatever the path taken. */
const ORDER: readonly StepId[] = ['welcome', 'areas', 'starters', 'name', 'intention']
/** Starter rows rise one after another after the step has slid in, at most five staggered. */
const ROW_DELAY = 0.18
const ROW_STAGGER_MAX = 5

const primary = 'h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40'
const quiet = 'h-12 w-full rounded-control font-semibold text-muted'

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
  const [error, setError] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const account = useAccount()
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

  const go = (s: StepId) => { setError(false); setDir(ORDER.indexOf(s) >= ORDER.indexOf(stepRef.current.step) ? 1 : -1); setStep(s) }
  const next = () => { const { idx: i, steps: st } = stepRef.current; if (st[i + 1]) go(st[i + 1]) }
  const back = () => {
    const { idx: i, steps: st } = stepRef.current
    if (i > 0) go(st[i - 1]); else if (mode === 'replay') onClose?.()
  }
  // The phone's Back button: one step back, and keep a history entry open while there is still a step to go back to.
  const systemBack = useCallback(() => { back(); if (stepRef.current.idx > 1) setLayerKey((k) => k + 1) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const clearDraft = () => { try { sessionStorage.removeItem(DRAFT_KEY) } catch { /* storage unavailable */ } }
  const finish = async (withIntention: boolean, withName = true) => {
    setBusy(true); setError(false)
    // The app tour starts after a first-run setup only (not Replay setup, not a restore). Marked before saving, so the
    // shell sees it the moment setup is done, and taken back if the save fails.
    if (mode === 'first') startTour()
    const habits = buildHabits(toStarterPicks(draft), toKey(new Date()), newId)
    const ok = await store.completeOnboarding({ name: withName ? draft.name : '', intention: withIntention ? draft.intention : '', habits })
    setBusy(false)
    if (!ok) { if (mode === 'first') clearTour(); setError(true); return }
    clearDraft()
    if (mode === 'replay') { toast({ message: habits.length ? `Added ${habits.length} ${habits.length === 1 ? 'habit' : 'habits'}` : 'Nothing added' }); onClose?.() }
  }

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

  const shell = (h1: string, body: string, content: ReactNode, footer: ReactNode) => (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="relative flex h-14 items-center justify-between pt-[var(--safe-t)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 flex h-14 items-center justify-center text-ink">
          <m.div layoutId={reduced ? undefined : 'telos-mark'} transition={reduced ? undefined : spring.soft}><Logo height={22} /></m.div>
        </div>
        {idx > 0 || mode === 'replay'
          ? <button type="button" onClick={back} aria-label={idx > 0 ? 'Back' : 'Close'} className="-ml-3 grid size-12 place-items-center text-muted"><Icon name={idx > 0 ? 'chevronLeft' : 'close'} size={22} /></button>
          : <span className="size-12" />}
        {numbers && <p className="text-sm font-medium text-muted" aria-hidden="true">{numbers.n} / {numbers.total}</p>}
      </header>
      <p className="sr-only" role="status" aria-live="polite">{numbers ? C.steps(numbers.n, numbers.total) : ''}</p>
      <main className="flex-1 pb-6">
        {step !== 'welcome' && <Band step={step} />}
        <h1 ref={title} tabIndex={-1} className="serif mt-4 text-[32px] leading-[36px] outline-none focus-visible:outline-none">{h1}</h1>
        <p className="mt-2 text-[16px] leading-6 text-muted">{body}</p>
        <div className="mt-6">{content}</div>
      </main>
      <footer className="sticky bottom-0 -mx-5 grid gap-1 bg-[var(--bg)] px-5 pb-[calc(var(--safe-b)+12px)] pt-3">{footer}</footer>
    </div>
  )

  let screen: ReactNode
  if (step === 'welcome') {
    screen = (
      <div className="relative flex min-h-[100dvh] flex-col pb-[calc(var(--safe-b)+12px)] pt-[calc(var(--safe-t)+24px)]">
        <WelcomeSky />
        <main className="relative flex flex-1 flex-col items-center text-center text-[#14222b]">
          <m.div layoutId={reduced ? undefined : 'telos-mark'} transition={reduced ? undefined : spring.soft}><Logo key={revealed ? 'drawn' : 'waiting'} height={56} drawLine /></m.div>
          <h1 ref={title} tabIndex={-1} className="serif mt-8 text-[34px] leading-[38px] outline-none focus-visible:outline-none">{C.welcome.title}</h1>
          <p className="mx-auto mt-3 max-w-[30ch] text-[16px] leading-6">{C.welcome.body}</p>
        </main>
        <div className="relative grid gap-2 text-white">
          <button type="button" className="h-14 w-full rounded-control bg-[#1f7a8c] font-semibold text-white" onClick={next}>{C.welcome.start}</button>
          {!account && <GoogleButton onProblem={setRestoreError} />}
          <input ref={fileInput} type="file" accept=".json,application/json" aria-label="Backup file" className="sr-only" tabIndex={-1} onChange={(e) => void pickFile(e.target.files?.[0])} />
          <button type="button" className="h-14 w-full rounded-control bg-white/15 font-semibold backdrop-blur" onClick={() => fileInput.current?.click()}>{C.welcome.restore}</button>
          <p className="text-center text-sm">{C.welcome.restoreHint}</p>
          <p className="text-center text-sm"><a className="underline" href="/privacy.html">Privacy policy</a> <span aria-hidden="true">|</span> <a className="underline" href="/terms.html">Terms</a></p>
          {restoreError && <p role="alert" className="text-center text-sm">{restoreError}</p>}
        </div>
      </div>
    )
  } else if (step === 'areas') {
    screen = shell(C.areas.title, C.areas.body,
      <div role="group" aria-label="Areas" className="grid gap-3">
        <p role="status" className="text-sm text-muted">{C.areas.hint(draft.areas.length)}</p>
        {AREAS.map((a) => {
          const on = draft.areas.includes(a.id)
          return (
            <button key={a.id} type="button" role="checkbox" aria-checked={on} onClick={() => setDraft((d) => toggleArea(d, a.id))}
              className={`flex min-h-16 w-full items-center justify-between gap-3 rounded-card bg-surface p-4 text-left ring-2 ${on ? 'ring-[var(--accent)]' : 'ring-transparent'}`}>
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-tint text-muted"><Icon name={startersFor(a.id)[0].icon} size={21} /></span>
              <span className="flex-1"><span className="block font-semibold">{a.title}</span><span className="block text-sm text-muted">{a.line}</span></span>
              {on && <Icon name="check" size={18} />}
            </button>
          )
        })}
      </div>,
      <>
        <button type="button" className={primary} disabled={draft.areas.length === 0} onClick={next}>{C.areas.next}</button>
        <button type="button" className={quiet} onClick={() => { setDraft((d) => ({ ...d, areas: [], picks: [] })); go('name') }}>{C.areas.blank}</button>
      </>)
  } else if (step === 'starters') {
    const full = draft.picks.length >= MAX_STARTERS
    let rowOrder = 0
    const hueOf = (s: Starter) => { const i = draft.picks.findIndex((p) => p.id === s.id); return i === -1 ? null : HABIT_PALETTE[i % HABIT_PALETTE.length] }
    screen = shell(C.starters.title, C.starters.body,
      <>
        <p role="status" aria-live="polite" className="mb-3 text-sm text-muted">{full ? C.starters.limit : `${draft.picks.length} of ${MAX_STARTERS}`}</p>
        {AREAS.filter((a) => draft.areas.includes(a.id)).map((a) => (
          <section key={a.id} aria-label={a.title} className="mb-6">
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-muted">{a.title}</h2>
            <ul className="grid gap-2">
              {startersFor(a.id).map((s) => {
                const pick = draft.picks.find((p) => p.id === s.id)
                const hue = hueOf(s)
                const blocked = full && !pick
                const order = Math.min(rowOrder++, ROW_STAGGER_MAX - 1)
                return (
                  <m.li key={s.id} className={`rounded-card bg-surface ring-2 ${pick ? 'ring-[var(--accent)]' : 'ring-transparent'}`}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={reduced ? { duration: duration.feedback } : { ...spring.soft, delay: ROW_DELAY + order * stagger.step }}>
                    <button type="button" role="checkbox" aria-checked={!!pick} aria-disabled={blocked || undefined} onClick={() => { if (!blocked) setDraft((d) => togglePick(d, s.id)) }}
                      className={`flex min-h-14 w-full items-center gap-3 p-3 text-left ${blocked ? 'opacity-45' : ''}`}>
                      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-tint text-muted"
                        style={hue === null ? undefined : { background: `hsl(${hue} 80% 55% / 0.14)`, color: `hsl(${hue} 60% var(--lightness))` }}><Icon name={s.icon} size={21} /></span>
                      <span className="min-w-0 flex-1 font-medium">{s.name}</span>
                      {pick && <Icon name="check" size={18} />}
                    </button>
                    {pick && (
                      <div role="radiogroup" aria-label={`${C.starters.when} ${s.name}`} className="flex flex-wrap gap-2 px-3 pb-3">
                        {TIMES.map((t) => (
                          <button key={t} type="button" role="radio" aria-checked={pick.timeOfDay === t} onClick={() => setDraft((d) => setPickTime(d, s.id, t))}
                            className={`min-h-12 rounded-full px-4 text-sm font-semibold ${pick.timeOfDay === t ? 'bg-ink text-on-ink' : 'bg-tint text-muted'}`}>{C.starters.times[t]}</button>
                        ))}
                      </div>
                    )}
                  </m.li>
                )
              })}
            </ul>
          </section>
        ))}
      </>,
      <>
        <button type="button" className={primary} disabled={draft.picks.length === 0} onClick={next}>{C.starters.next}</button>
        <button type="button" className={quiet} onClick={() => { setDraft((d) => ({ ...d, picks: [] })); next() }}>{C.starters.skip}</button>
      </>)
  } else if (step === 'name') {
    const first = firstName(draft.name)
    const hello = greetingWord(new Date().getHours())
    screen = shell(C.name.title, C.name.body,
      <>
        <div className="flex items-center gap-4 rounded-card bg-surface p-5">
          <span aria-hidden="true" data-testid="avatar-preview" className="grid size-14 shrink-0 place-items-center rounded-full bg-ink text-2xl font-medium text-on-ink">{(first[0] ?? 'T').toUpperCase()}</span>
          <p data-testid="greeting-preview" className="min-w-0 text-[17px] font-medium leading-6">{first ? `${hello}, ${first}` : hello}</p>
        </div>
        <label htmlFor="ob-name" className="mb-2 mt-6 block px-1 text-[13px] font-semibold text-muted">{C.name.label}</label>
        <input id="ob-name" value={draft.name} maxLength={NAME_MAX} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && draft.name.trim()) next() }}
          className="h-14 w-full rounded-control bg-surface px-4 text-[17px] outline-none ring-1 ring-[var(--line)] focus:ring-2 focus:ring-accent" />
      </>,
      <>
        <button type="button" className={primary} disabled={!draft.name.trim()} onClick={next}>{C.name.next}</button>
        <button type="button" className={quiet} onClick={() => { setName(''); next() }}>{C.name.skip}</button>
      </>)
  } else {
    screen = shell(C.intention.title, C.intention.body,
      <>
        <label htmlFor="ob-intention" className="mb-2 block px-1 text-[13px] font-semibold text-muted">{C.intention.label}</label>
        <input id="ob-intention" value={draft.intention} maxLength={INTENTION_MAX} placeholder={C.intention.placeholder} enterKeyHint="done"
          onChange={(e) => setIntention(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !busy) void finish(true) }}
          className="h-14 w-full rounded-control bg-surface px-4 text-[17px] outline-none ring-1 ring-[var(--line)] focus:ring-2 focus:ring-accent" />
        {error && (
          <div role="alert" className="mt-4 rounded-card bg-surface p-4">
            <p className="font-semibold">{C.error.title}</p>
            <p className="mt-1 text-sm text-muted">{C.error.body}</p>
          </div>
        )}
      </>,
      <>
        <button type="button" className={primary} disabled={busy} onClick={() => void finish(true)}>{busy ? 'Saving…' : error ? C.error.retry : C.intention.finish}</button>
        <button type="button" className={quiet} disabled={busy} onClick={() => { setIntention(''); void finish(false) }}>{C.intention.skip}</button>
      </>)
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto overflow-x-hidden bg-[var(--bg)]">
      <div className="relative mx-auto max-w-[480px] px-5">
        <AnimatePresence mode="popLayout" custom={dir} initial={false}>
          <m.div key={step} custom={dir} variants={slideStep(reduced)} initial="enter" animate="center" exit="exit">{screen}</m.div>
        </AnimatePresence>
      </div>
      {idx > 0 && <BackLayer key={layerKey} onBack={systemBack} />}
      <ConfirmSheet open={!!pending} onClose={() => setPending(null)} title="Import this backup?" confirmLabel="Import" busy={restoring} onConfirm={() => void confirmRestore()}
        body={sum ? `It has ${sum.habits} ${sum.habits === 1 ? 'habit' : 'habits'} and ${sum.days} ${sum.days === 1 ? 'day' : 'days'} of history. It replaces whatever is saved on this phone.` : ''} />
    </div>
  )
}
