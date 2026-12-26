import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { ConfirmSheet } from '../../components/settings'
import { Logo } from '../../components/Logo'
import { useToast } from '../../components/Toast'
import { toKey } from '../../domain/dates'
import { AREAS, MAX_STARTERS, buildHabits, startersFor } from '../../domain/starters'
import type { Data } from '../../domain/types'
import { Icon } from '../../icons'
import { useBackLayer } from '../../lib/backstack'
import { clearTour, startTour } from '../../lib/tour'
import { slideStep, spring } from '../../motion/tokens'
import { BackupError, summarize } from '../../state/backup'
import type { Store } from '../../state/store'
import { readBackupFile } from '../you/dataActions'
import { greetingWord } from '../Screens'
import { firstName } from '../you/NamePage'
import { ONBOARDING_COPY as C } from './copy'
import { GoogleButton, Stage, stageHeight, WelcomeSky } from './visuals'
import { useAccount } from '../../lib/account'
import {
  DRAFT_KEY, INTENTION_MAX, NAME_MAX, TIMES, emptyDraft, parseDraft, serializeDraft, setPickTime, stepNumbers, stepsFor,
  toStarterPicks, toggleArea, togglePick, type Draft, type FlowMode, type StepId,
} from './flow'

const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `h-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

/** Steps in their fixed order, so a move is sideways forward or back whatever the path taken. */
const ORDER: readonly StepId[] = ['welcome', 'areas', 'starters', 'name', 'intention', 'ready']
/** Starter rows rise one after another after the step has slid in, at most five staggered. */
const ROW_DELAY = 0.18

const primary = 'h-13 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40'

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

  const go = (s: StepId) => { setError(false); setTyping(false); setDir(ORDER.indexOf(s) >= ORDER.indexOf(stepRef.current.step) ? 1 : -1); setStep(s) }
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
      <main className="flex-1 pb-3" style={{ paddingTop: stageHeight(typing) }}>
        <h1 ref={title} tabIndex={-1} className="serif text-[28px] leading-8" style={{ outline: 'none' }}>{h1}</h1>
        <p className="mt-1 text-sm leading-5 text-muted">{body}</p>
        <div className="mt-4">{content}</div>
      </main>
      <footer className="sticky bottom-0 -mx-5 grid bg-[var(--bg)] px-5 pb-[calc(var(--safe-b)+12px)] pt-2">{footer}</footer>
    </div>
  )
  const field = { onFocus: () => setTyping(true), onBlur: () => setTyping(false) }
  const skip: Partial<Record<StepId, { text: string; label: string; run: () => void }>> = {
    areas: { text: C.areas.blank, label: C.areas.blank, run: () => { setDraft((d) => ({ ...d, areas: [], picks: [] })); go('name') } },
    starters: { text: 'Skip', label: C.starters.skip, run: () => { setDraft((d) => ({ ...d, picks: [] })); next() } },
    name: { text: 'Skip', label: C.name.skip, run: () => { setName(''); next() } },
    intention: { text: 'Skip', label: C.intention.skip, run: () => { setIntention(''); next() } },
  }
  const tile = (on: boolean) => `relative flex h-full w-full flex-col items-start justify-center rounded-card bg-surface p-3 text-left ring-2 transition active:scale-[.97] ${on ? 'ring-[var(--accent)]' : 'ring-transparent'}`
  const tick = <span className="absolute right-3 top-3 text-accent"><Icon name="check" size={18} /></span>
  const chosen = toStarterPicks(draft)

  let screen: ReactNode
  if (step === 'welcome') {
    screen = (
      <div className="relative flex min-h-[100dvh] flex-col pb-[calc(var(--safe-b)+12px)] pt-[calc(var(--safe-t)+24px)]">
        <WelcomeSky />
        <main className="relative flex flex-1 flex-col items-center text-center text-[#14222b]">
          <m.div layoutId={reduced ? undefined : 'telos-mark'} transition={reduced ? undefined : spring.soft}><Logo key={revealed ? 'drawn' : 'waiting'} height={56} drawLine /></m.div>
          <h1 ref={title} tabIndex={-1} className="serif mt-8 text-[34px] leading-[38px]" style={{ outline: 'none' }}>{C.welcome.title}</h1>
          <p className="mx-auto mt-3 max-w-[30ch] text-[16px] leading-6">{C.welcome.body}</p>
        </main>
        <div className="relative grid gap-2 text-white">
          <button type="button" className="h-14 w-full rounded-control bg-[#0F1B33] font-semibold text-white" onClick={next}>{C.welcome.start}</button>
          {!account && <GoogleButton onProblem={setRestoreError} />}
          <input ref={fileInput} type="file" accept=".json,application/json" aria-label="Backup file" className="sr-only" tabIndex={-1} onChange={(e) => void pickFile(e.target.files?.[0])} />
          <button type="button" className="h-12 w-full font-semibold" onClick={() => fileInput.current?.click()}>{C.welcome.restore}</button>
          <p className="text-center text-sm"><a className="underline" href="/privacy.html">Privacy policy</a> <span aria-hidden="true">|</span> <a className="underline" href="/terms.html">Terms</a></p>
          {restoreError && <p role="alert" className="text-center text-sm">{restoreError}</p>}
        </div>
      </div>
    )
  } else if (step === 'areas') {
    screen = shell(C.areas.title, C.areas.body,
      <div role="group" aria-label="Areas" className="grid grid-cols-2 gap-2">
        {AREAS.map((a) => {
          const on = draft.areas.includes(a.id)
          return (
            <button key={a.id} type="button" role="checkbox" aria-checked={on} onClick={() => setDraft((d) => toggleArea(d, a.id))} className={`${tile(on)} min-h-[68px] last:col-span-2`}>
              <span className="flex items-center gap-2 text-[15px] font-semibold leading-5"><span aria-hidden="true" className="text-muted"><Icon name={startersFor(a.id)[0].icon} size={18} /></span>{a.title}</span>
              <span className="mt-1 block text-xs text-muted">{a.line}</span>
              {on && tick}
            </button>
          )
        })}
      </div>,
      <button type="button" className={primary} disabled={draft.areas.length === 0} onClick={next}>{C.areas.next}</button>)
  } else if (step === 'starters') {
    const full = draft.picks.length >= MAX_STARTERS
    const areas = AREAS.filter((a) => draft.areas.includes(a.id))
    const active = areas.find((a) => a.id === tab) ?? areas[0]
    screen = shell(C.starters.title, full ? C.starters.limit : `${draft.picks.length} of ${MAX_STARTERS} chosen`,
      <>
        {areas.length > 1 && (
          <div role="tablist" className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5">
            {areas.map((a) => <button key={a.id} type="button" role="tab" aria-selected={a.id === active?.id} onClick={() => setTab(a.id)} className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${a.id === active?.id ? 'bg-[var(--accent)] text-white' : 'bg-tint text-muted'}`}>{a.title}</button>)}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {active && startersFor(active.id).map((s) => {
            const on = draft.picks.some((p) => p.id === s.id)
            const blocked = full && !on
            return (
              <button key={s.id} type="button" role="checkbox" aria-checked={on} aria-disabled={blocked || undefined} onClick={() => { if (!blocked) setDraft((d) => togglePick(d, s.id)) }} className={`${tile(on)} min-h-[72px] ${blocked ? 'opacity-45' : ''}`}>
                <span aria-hidden="true" className="mb-1 text-muted"><Icon name={s.icon} size={20} /></span>
                <span className="text-sm font-medium leading-[18px]">{s.name}</span>
                {on && tick}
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
          <p data-testid="greeting-preview" className="min-w-0 font-medium">{first ? `${hello}, ${first}` : hello}</p>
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
          {C.intention.ideas.map((idea) => <button key={idea} type="button" aria-pressed={draft.intention === idea} onClick={() => setIntention(idea)} className={`min-h-13 rounded-control px-3 text-sm font-medium ${draft.intention === idea ? 'bg-[var(--accent)] text-white' : 'bg-tint text-muted'}`}>{idea}</button>)}
        </div>
      </>,
      <button type="button" className={primary} onClick={next}>{C.intention.next}</button>)
  } else {
    screen = shell(C.ready.title(firstName(draft.name)), chosen.length ? C.ready.body : C.ready.empty,
      <>
        {draft.intention && <p className="serif mb-2 truncate text-lg">{draft.intention}</p>}
        <ul className="grid gap-2">
          {chosen.map(({ starter, timeOfDay }, i) => (
            <m.li key={starter.id} className="flex min-h-13 items-center gap-3 rounded-card bg-surface py-1 pl-3 pr-2"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring.soft, delay: ROW_DELAY + i * 0.08 }}>
              <span aria-hidden="true" className="text-muted"><Icon name={starter.icon} size={20} /></span>
              <span className="flex-1 text-sm font-medium leading-[18px]">{starter.name}</span>
              <select aria-label={`${C.starters.when} ${starter.name}`} value={timeOfDay} onChange={(e) => setDraft((d) => setPickTime(d, starter.id, e.target.value as typeof timeOfDay))}
                className="h-11 rounded-full bg-tint px-3 text-sm font-semibold text-[var(--accent-text)]">
                {TIMES.map((t) => <option key={t} value={t}>{C.starters.times[t]}</option>)}
              </select>
            </m.li>
          ))}
        </ul>
        {error && (
          <div role="alert" className="mt-3 rounded-card bg-surface p-3">
            <p className="font-semibold">{C.error.title}</p>
            <p className="mt-1 text-sm text-muted">{C.error.body}</p>
          </div>
        )}
      </>,
      <button type="button" className={primary} disabled={busy} onClick={() => void finish(true)}>{busy ? 'Saving…' : error ? C.error.retry : C.ready.finish}</button>)
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto overflow-x-hidden bg-[var(--bg)]">
      <div className="relative mx-auto max-w-[480px] px-5">
        {step !== 'welcome' && (
          <>
            <Stage step={step} typing={typing} />
            <div className="absolute inset-x-2 top-[calc(var(--safe-t)+4px)] z-10 flex items-center gap-2">
              <button type="button" onClick={back} aria-label={idx > 0 ? 'Back' : 'Close'} className="grid size-12 place-items-center text-ink"><Icon name={idx > 0 ? 'chevronLeft' : 'close'} size={22} /></button>
              <div aria-hidden="true" className="h-0.5 flex-1 overflow-hidden rounded-full bg-[var(--line)]"><div className="h-full origin-left bg-[var(--gold)] transition-transform duration-500" style={{ transform: `scaleX(${ORDER.indexOf(step) / (ORDER.length - 1)})` }} /></div>
              {skip[step] ? <button type="button" aria-label={skip[step]!.label} onClick={skip[step]!.run} className="min-h-11 px-2 text-sm font-semibold text-ink">{skip[step]!.text}</button> : <span className="w-2" />}
            </div>
            <p className="sr-only" role="status" aria-live="polite">{numbers ? C.steps(numbers.n, numbers.total) : ''}</p>
          </>
        )}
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
