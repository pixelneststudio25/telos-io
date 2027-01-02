import { m, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { GoalLine } from '../../components/GoalLine'
import { ChoiceCard, SegmentedControl, SettingsGroup } from '../../components/settings'
import type { Settings } from '../../domain/types'
import { haptic } from '../../lib/haptics'
import { setBackgrounds } from '../../lib/backgroundPref'
import { playSound, type SoundKind } from '../../lib/sound'
import { spring } from '../../motion/tokens'
import type { Store } from '../../state/store'
import { radioKeys } from '../challenges/shared'

type Theme = Settings['theme']
type Reward = Settings['reward']

const THEMES: readonly Theme[] = ['device', 'light', 'dark', 'auto']
const REWARDS: readonly Reward[] = ['quiet', 'balanced', 'full']

/** Fixed palettes for the previews, so each card shows its own theme whatever the app is showing now. */
const LIGHT = { bg: '#FAFBFD', surface: '#FFFFFF', ink: '#0F1B33', line: '#2F7FA8', muted: '#C9D3E0' }
const DARK = { bg: '#0B1220', surface: '#131C2E', ink: '#EAEFF7', line: '#5BA8CF', muted: '#2A3752' }

function Mini({ p }: { p: typeof LIGHT }) {
  return (
    <div className="h-full w-full p-2" style={{ background: p.bg }}>
      <div className="h-1.5 w-8 rounded-full" style={{ background: p.ink }} />
      <div className="mt-1.5 h-[3px] w-full rounded-full" style={{ background: p.muted }}><div className="h-full w-2/3 rounded-full" style={{ background: p.line }} /></div>
      {[0, 1].map((i) => (
        <div key={i} className="mt-1.5 flex items-center gap-1.5 rounded-md p-1" style={{ background: p.surface }}>
          <span className="size-2.5 rounded-full" style={{ background: i === 0 ? p.line : 'transparent', boxShadow: i === 0 ? 'none' : `inset 0 0 0 1.5px ${p.muted}` }} />
          <span className="h-1 flex-1 rounded-full" style={{ background: p.muted }} />
        </div>
      ))}
    </div>
  )
}

/** A miniature Today screen in the theme's own colors. Device shows light and dark side by side, split on a diagonal. */
export function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <div data-testid={`theme-preview-${theme}`} className="relative h-24 overflow-hidden rounded-control ring-1 ring-[var(--line)]">
      {theme === 'light' && <Mini p={LIGHT} />}
      {theme === 'auto' && <div className="flex h-full"><div className="w-1/2 overflow-hidden"><Mini p={LIGHT} /></div><div className="w-1/2 overflow-hidden"><Mini p={DARK} /></div></div>}
      {theme === 'dark' && <Mini p={DARK} />}
      {theme === 'device' && (
        <>
          <Mini p={LIGHT} />
          <div className="absolute inset-0" style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }}><Mini p={DARK} /></div>
        </>
      )}
    </div>
  )
}

const THEME_COPY: Record<Theme, { title: string; body: string }> = {
  device: { title: 'Device', body: 'Follows your phone, light by day and dark by night if it does.' },
  light: { title: 'Light', body: 'Always light.' },
  dark: { title: 'Dark', body: 'Always dark. Easier on the eyes at night.' },
  auto: { title: 'Auto', body: 'Follows the clock: night colors from 7 pm to 6 am.' },
}

export function AppearancePage({ store, theme, faithQuotes = false }: { store: Store; theme: Theme; faithQuotes?: boolean }) {
  const set = (t: Theme) => void store.updateSettings({ theme: t })
  return (<>
    <div role="radiogroup" aria-label="Appearance" className="grid gap-3 pb-6">
      {THEMES.map((t) => (
        <div key={t} onKeyDown={radioKeys(THEMES, theme, set) as never}>
          <ChoiceCard selected={t === theme} onSelect={() => set(t)} title={THEME_COPY[t].title} body={THEME_COPY[t].body}><ThemePreview theme={t} /></ChoiceCard>
        </div>
      ))}
    </div>
    <label className="flex min-h-14 items-center justify-between gap-4 pb-8">
      <span><span className="block text-[16px] font-semibold">Christian mode</span><span className="block text-[13px] leading-5 text-muted">Bible verses among your quotes.</span></span>
      <input type="checkbox" role="switch" checked={faithQuotes} onChange={(e) => void store.updateSettings({ christian: e.target.checked, faithQuotes: e.target.checked })} className="size-6 shrink-0" />
    </label>
  </>)
}

const REWARD_COPY: Record<Reward, { title: string; body: string }> = {
  quiet: { title: 'Quiet', body: 'No gold sweep and no goal line on your weekly recap. Calm and plain.' },
  balanced: { title: 'Balanced', body: 'The gold line sweeps when you finish a day or a challenge.' },
  full: { title: 'Full', body: 'Everything in Balanced, and your weekly recap line turns gold after a perfect week.' },
}

/** A tiny goal line that shows what each style does. Quiet shows none; Balanced fills; Full goes gold. */
export function RewardDemo({ reward }: { reward: Reward }) {
  if (reward === 'quiet') return <div data-testid="reward-demo-quiet" className="flex h-5 items-center gap-2 text-xs text-muted"><span className="size-3 rounded-full bg-ink" />Done. Nothing more.</div>
  return (
    <div data-testid={`reward-demo-${reward}`} className="flex h-5 items-center">
      <GoalLine value={reward === 'full' ? 1 : 0.7} complete={reward === 'full'} sweep={false} thick label={`${REWARD_COPY[reward].title} preview`} className="w-full" />
    </div>
  )
}

export function RewardPage({ store, reward }: { store: Store; reward: Reward }) {
  const set = (r: Reward) => void store.updateSettings({ reward: r })
  return (
    <div role="radiogroup" aria-label="Reward style" className="grid gap-3 pb-8">
      {REWARDS.map((r) => (
        <div key={r} onKeyDown={radioKeys(REWARDS, reward, set) as never}>
          <ChoiceCard selected={r === reward} onSelect={() => set(r)} title={REWARD_COPY[r].title} body={REWARD_COPY[r].body}><RewardDemo reward={r} /></ChoiceCard>
        </div>
      ))}
    </div>
  )
}

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export function WeekStartPage({ store, weekStart }: { store: Store; weekStart: 0 | 1 }) {
  const order = weekStart === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6]
  return (
    <div className="pb-8">
      <SegmentedControl name="weekstart" label="Week starts on" value={weekStart} onChange={(v) => void store.updateSettings({ weekStart: v })}
        options={[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }]} />
      <ol aria-label="Your week" data-testid="week-strip" className="mt-6 grid grid-cols-7 gap-1.5 rounded-card bg-surface p-4">
        {order.map((d, i) => (
          <li key={d} className="grid justify-items-center gap-2">
            <span className="text-xs font-semibold text-muted">{DAY_LABELS[d]}</span>
            <span className={`h-1 w-full rounded-full ${i === 0 ? 'bg-[var(--accent)]' : 'bg-tint'}`} />
          </li>
        ))}
      </ol>
      <p className="mt-3 px-1 text-sm leading-6 text-muted">Weekly targets, the recap and the heatmap start their week on this day. Nothing you logged changes.</p>
    </div>
  )
}

/** Whether this device can vibrate from a web page. Android can; iPhone cannot. */
export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

export function HapticsPage({ store, haptics }: { store: Store; haptics: boolean }) {
  const [note, setNote] = useState('')
  const test = (kind: 'tick' | 'success') => {
    if (!haptics) { setNote('Haptics are off. Turn them on to feel it.'); return }
    if (!canVibrate()) { setNote('This device can’t vibrate from a web page. iPhone doesn’t allow it; Android does.'); return }
    haptic(true, kind)
    setNote(kind === 'tick' ? 'Sent a tick.' : 'Sent the finish pattern.')
  }
  return (
    <div className="pb-8">
      <SegmentedControl name="haptics" label="Haptics" value={haptics ? 'on' : 'off'} onChange={(v) => { void store.updateSettings({ haptics: v === 'on' }); setNote('') }}
        options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
      <SettingsGroup title="Try it">
        <button type="button" onClick={() => test('tick')} className="flex min-h-14 w-full items-center px-4 text-left text-[16px] font-medium active:bg-tint">Test a tick</button>
        <button type="button" onClick={() => test('success')} className="flex min-h-14 w-full items-center px-4 text-left text-[16px] font-medium active:bg-tint">Test the finish pattern</button>
      </SettingsGroup>
      <p role="status" aria-live="polite" className="mt-3 min-h-6 px-1 text-sm text-muted">{note}</p>
      <p className="mt-2 px-1 text-xs leading-5 text-muted">Android phones vibrate. iPhones don’t allow web pages to vibrate, so on iPhone you will feel nothing here.</p>
    </div>
  )
}

export function SoundPage({ store, sound }: { store: Store; sound: boolean }) {
  const [note, setNote] = useState('')
  const test = (kind: SoundKind) => {
    if (!sound) { setNote('Sound is off. Turn it on to hear it.'); return }
    setNote(playSound(true, kind) ? 'Played.' : 'This device can’t play sound from a web page right now.')
  }
  return (
    <div className="pb-8">
      <SegmentedControl name="sound" label="Sound" value={sound ? 'on' : 'off'} onChange={(v) => { void store.updateSettings({ sound: v === 'on' }); setNote('') }}
        options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
      <SettingsGroup title="Try it">
        <button type="button" onClick={() => test('complete')} className="flex min-h-14 w-full items-center px-4 text-left text-[16px] font-medium active:bg-tint">Play the done sound</button>
        <button type="button" onClick={() => test('milestone')} className="flex min-h-14 w-full items-center px-4 text-left text-[16px] font-medium active:bg-tint">Play the milestone sound</button>
        <button type="button" onClick={() => test('timer')} className="flex min-h-14 w-full items-center px-4 text-left text-[16px] font-medium active:bg-tint">Play the timer sound</button>
      </SettingsGroup>
      <p role="status" aria-live="polite" className="mt-3 min-h-6 px-1 text-sm text-muted">{note}</p>
      <p className="mt-2 px-1 text-xs leading-5 text-muted">Plays only while Telos is open. On iPhone it follows the ringer switch, so flip it to ring. Notifications use your phone’s own sound; web apps can’t change that.</p>
    </div>
  )
}

export function BackgroundsPage({ on }: { on: boolean }) {
  const [note, setNote] = useState('')
  return (
    <div className="pb-8">
      <SegmentedControl name="backgrounds" label="Backgrounds" value={on ? 'on' : 'off'} onChange={(v) => { setBackgrounds(v === 'on'); setNote(v === 'on' ? 'Backgrounds on' : 'Backgrounds off') }}
        options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
      <p role="status" aria-live="polite" className="mt-3 min-h-6 px-1 text-sm text-muted">{note}</p>
      <p className="mt-2 px-1 text-xs leading-5 text-muted">A soft colour glow behind each tab. Today follows the time of day, and a Season brings its own colours. It never sits behind text, and it is gentler in light mode. Off gives the plain look.</p>
    </div>
  )
}

export function AddSidePage({ store, addSide }: { store: Store; addSide: 'left' | 'right' }) {
  const reduced = useReducedMotion()
  return (
    <div className="pb-8">
      <SegmentedControl name="addside" label="Add button side" value={addSide} onChange={(v) => void store.updateSettings({ addSide: v })}
        options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} />
      <div aria-hidden="true" className="mx-auto mt-6 w-40 rounded-[28px] border-[3px] border-[var(--ink)] bg-surface p-2" data-testid="phone" data-side={addSide}>
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-tint" />
        <div className="relative h-52 rounded-[18px] bg-[var(--bg)] p-2">
          {[70, 48, 60].map((w, i) => <div key={i} className="mb-2 flex items-center gap-1.5"><span className="size-3 rounded-full bg-tint" /><span className="h-1.5 rounded-full bg-tint" style={{ width: `${w}%` }} /></div>)}
          <m.span className="absolute bottom-3 grid size-9 place-items-center rounded-full bg-ink text-on-ink" style={{ fontSize: 18, lineHeight: 1 }}
            initial={false} animate={{ left: addSide === 'left' ? 10 : 'calc(100% - 46px)' }} transition={reduced ? { duration: 0.1 } : spring.soft}>+</m.span>
        </div>
      </div>
      <p className="mt-4 px-1 text-sm leading-6 text-muted">Pick the side your thumb reaches. The Add button on Today and Habits moves right away.</p>
    </div>
  )
}
