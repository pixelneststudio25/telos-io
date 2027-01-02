import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../icons'
import { useToast } from '../../components/Toast'
import { addDays } from '../../domain/dates'
import { HABIT_PALETTE } from '../../domain/palette'
import type { DateKey, Habit, MyTemplate } from '../../domain/types'
import { useBackLayer } from '../../lib/backstack'
import { haptic } from '../../lib/haptics'
import { useStore, type Store } from '../../state/store'
import { GROUPS, TEMPLATES, type Group, type Template, type TemplateHabit } from './data'
import './templates.css'

const art = import.meta.glob(['../../assets/slides/*.webp', '../../assets/onboarding/{trailhead,camp,summit,dawn,day}.webp', '../../assets/{bg-trail,bg-habits,bg-you,stone-path,summit-path,sunrise,pines}.webp'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const ART = Object.keys(art).sort().map((k) => art[k]!)
const picture = (id: string) => ART[Math.max(0, TEMPLATES.findIndex((x) => x.id === id)) % ART.length]
const GROUP_ICON: Record<Group, string> = { Study: 'language', Faith: 'pen', Health: 'drop', Mind: 'breathe', 'Work and money': 'target', 'Home and people': 'heart' }
const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const same = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
const field = 'h-12 w-full rounded-[14px] border border-[var(--line)] bg-surface px-4'
const row = 'rounded-[14px] bg-surface p-3'

type Draft = TemplateHabit & { time: Habit['timeOfDay']; have: boolean }
interface Open { id: string; name: string; group: Group; own: boolean; list: Draft[] }

export default function TemplatesScreen({ store, today, onClose }: { store: Store; today: DateKey; onClose: () => void }) {
  const { data } = useStore(store)
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Open | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [adding, setAdding] = useState('')
  const [season, setSeason] = useState(false)
  const [busy, setBusy] = useState(false)
  useBackLayer(true, onClose)
  useBackLayer(!!open, () => setOpen(null))

  const faith = !!data.settings.christian
  const active = data.habits.filter((h) => !h.archivedAt)
  const owns = (h: TemplateHabit) => active.some((x) => (h.ritual ? x.ritual === h.ritual : same(x.name) === same(h.name)))
  const draft = (h: TemplateHabit & { time?: Habit['timeOfDay'] }): Draft => ({ ...h, time: h.time ?? 'anytime', have: owns(h), on: h.on && !owns(h) })
  const show = (id: string, name: string, group: Group, own: boolean, habits: readonly TemplateHabit[]) => { haptic(data.settings.haptics); setEditing(null); setSeason(false); setAdding(''); setOpen({ id, name, group, own, list: habits.map(draft) }) }
  const openTemplate = (x: Template) => show(x.id, x.name, x.group, false, x.habits)
  const saved = data.settings.templates ?? []
  const mine = saved.filter((m) => !m.gone)
  const keep = (next: MyTemplate) => void store.updateSettings({ templates: [...saved.filter((m) => m.id !== next.id), next] })
  const all = TEMPLATES.filter((x) => x.group !== 'Faith' || faith)
  const q = query.trim().toLowerCase()
  const found = all.filter((x) => `${x.name} ${x.group} ${x.habits.map((h) => h.name).join(' ')}`.toLowerCase().includes(q))
  // Suggested: faith first in Christian mode, then sets the person has not already mostly taken.
  const suggested = [...(faith ? ['daily-walk-with-god'] : []), 'campus-day', 'school-day', 'sleep-and-energy', 'less-phone', 'start-moving']
    .map((id) => all.find((x) => x.id === id)!).filter((x) => x && x.habits.filter(owns).length < 2).slice(0, 3)

  const card = (x: Template) => <button key={x.id} type="button" className="tpl-card" style={{ backgroundImage: `url(${picture(x.id)})` }} onClick={() => openTemplate(x)}><b className="serif text-[18px] leading-6">{x.name}</b><small>{x.habits.length} habits</small></button>
  const section = (title: string, list: readonly Template[]) => list.length > 0 && <section key={title}><h2 className="serif mb-2 mt-5 text-[20px]">{title}</h2><div className="tpl-row">{list.map(card)}</div></section>

  const chosen = open?.list.filter((h) => h.on) ?? []
  const change = (i: number, patch: Partial<Draft>) => setOpen((o) => o && { ...o, list: o.list.map((h, n) => (n === i ? { ...h, ...patch } : h)) })
  const addOwn = () => {
    const name = adding.trim()
    if (!name || !open) return
    setOpen({ ...open, list: [...open.list, draft({ name, type: 'done', on: true, days: [0, 1, 2, 3, 4, 5, 6] })] })
    setAdding('')
  }
  const apply = async () => {
    if (!open || busy) return
    setBusy(true)
    const ids: string[] = []
    const start = data.habits.length
    chosen.forEach((h, i) => {
      const habit: Habit = {
        id: crypto.randomUUID(), name: h.name, type: h.type, days: h.days, daysMode: 'set', goal: h.goal ?? 1, minutes: h.minutes ?? 10,
        items: (h.items ?? []).map((name, order) => ({ id: crypto.randomUUID(), name, days: 'all' as const, createdAt: today, order })),
        timeOfDay: h.time, icon: h.ritual === 'confessions' ? 'candle' : h.ritual === 'gratitude' ? 'journal' : GROUP_ICON[open.group],
        hue: HABIT_PALETTE[(start + i) % HABIT_PALETTE.length]!, createdAt: today, allowedMisses: 0, trackStreak: true, order: start + i,
        ...(h.ritual ? { ritual: h.ritual } : {}),
      }
      store.addHabit(habit)
      ids.push(habit.id)
    })
    try {
      if (season) await store.createSeason({ id: crypto.randomUUID(), name: open.name, startsAt: today, endsAt: addDays(today, 29), habitIds: ids }, ids)
      toast({ message: `${ids.length} ${ids.length === 1 ? 'habit' : 'habits'} added` })
    } catch { toast({ message: 'Habits added, but the Season could not be made' }) }
    onClose()
  }
  const save = () => {
    if (!open || !chosen.length || !open.name.trim()) return
    const id = open.own ? open.id : `mine-${open.id}`
    const habits = chosen.map(({ have: _have, ...h }) => h)
    keep({ id, name: open.name.trim(), group: open.group, habits, at: Date.now() })
    setOpen({ ...open, id, own: true })
    toast({ message: 'Saved to My templates' })
  }
  const remove = () => {
    const old = mine.find((m) => m.id === open?.id)
    if (!old) return
    keep({ ...old, habits: [], gone: true, at: Date.now() })
    setOpen(null)
    // Undo reads the store afresh, so anything saved in the meantime is kept.
    toast({ message: 'Template deleted', action: { label: 'Undo', onClick: () => void store.updateSettings({ templates: [...(store.getSnapshot().data.settings.templates ?? []).filter((m) => m.id !== old.id), { ...old, at: Date.now() }] }) } })
  }
  const fromMine = () => show(`mine-${crypto.randomUUID()}`, '', 'Home and people', true, active.slice(0, 20).map((h) => ({ name: h.name, type: h.type, on: false, days: h.days, goal: h.goal, minutes: h.minutes, items: h.items.filter((i) => !i.archivedAt).map((i) => i.name), ritual: h.ritual })))

  return createPortal(
    <div key={open?.id ?? 'home'} role="dialog" aria-modal="true" aria-label="Templates" className="fixed inset-0 z-40 overflow-y-auto bg-bg pb-10">
      <header className="tpl-head" style={{ backgroundImage: `url(${picture(open?.id.replace(/^mine-/, '') ?? 'campus-day')})` }}>
        <button type="button" aria-label="Back" onClick={() => (open ? setOpen(null) : onClose())} className="absolute left-3 top-[calc(var(--safe-t)+8px)] grid size-12 place-items-center rounded-full bg-black/40"><Icon name="chevronLeft" /></button>
        <div className="mx-auto w-full max-w-[440px] px-5">
          <h1 className="serif text-[28px] leading-8">{open ? open.name || 'Your new set' : 'Templates'}</h1>
          <p className="text-sm text-white/85">{open ? `${chosen.length} chosen` : 'Start with a set, then make it yours.'}</p>
        </div>
      </header>
      <div className="mx-auto max-w-[440px] px-5">
        {!open ? <>
          <input type="search" aria-label="Search templates" placeholder="Search: study, sleep, money…" value={query} onChange={(e) => setQuery(e.target.value)} className={`${field} mt-4`} />
          {q ? <>{section('Results', found)}{!found.length && <p className="mt-6 text-center text-muted">No set matches yet. Build your own below.</p>}</> : <>
            {section('Suggested for you', suggested)}
            {mine.length > 0 && <section><h2 className="serif mb-2 mt-5 text-[20px]">My templates</h2><div className="grid gap-2">{mine.map((m) => <button key={m.id} type="button" className={`${row} flex min-h-13 justify-between text-left`} onClick={() => show(m.id, m.name, m.group as Group, true, m.habits.map((h) => ({ ...h, on: true })))}>{m.name}<span className="text-muted">{m.habits.length} habits</span></button>)}</div></section>}
            {GROUPS.map((g) => section(g, all.filter((x) => x.group === g)))}
          </>}
          <button type="button" className="btn btn-secondary mt-5 min-h-13 w-full" onClick={fromMine}>Build your own</button>
        </> : <>
          {open.own && <input aria-label="Template name" placeholder="Name your set" maxLength={40} value={open.name} onChange={(e) => setOpen({ ...open, name: e.target.value })} className={`${field} mt-4`} />}
          <ul className="mt-4 grid gap-2">{open.list.map((h, i) => <li key={i} className={row}>
            <div className="flex items-center gap-3">
              <input type="checkbox" className="size-6 shrink-0 accent-[var(--accent)]" aria-label={h.name} checked={h.on} onChange={(e) => change(i, { on: e.target.checked })} />
              <span className="min-w-0 flex-1">{h.name}<small className="block text-muted">{h.have ? 'You already have this' : `${h.type === 'timer' ? `Timer ${h.minutes} min` : h.type === 'count' ? `Count ${h.goal}` : h.type === 'checklist' ? 'Checklist' : 'Tick'} · ${h.days.length === 7 ? 'Every day' : h.days.map((d) => NAMES[d]!.slice(0, 3)).join(', ')}`}</small></span>
              <button type="button" aria-expanded={editing === i} className="min-h-11 px-2 text-sm font-semibold text-accent-text" onClick={() => setEditing(editing === i ? null : i)}>Edit</button>
            </div>
            {editing === i && <div className="mt-3 grid gap-2">
              <input aria-label="Habit name" value={h.name} maxLength={60} onChange={(e) => change(i, { name: e.target.value })} className={field} />
              <div className="flex justify-between">{DAY.map((d, n) => <button key={n} type="button" aria-label={NAMES[n]} aria-pressed={h.days.includes(n)} className={`size-10 rounded-full text-sm font-semibold ${h.days.includes(n) ? 'bg-accent text-white' : 'bg-tint text-muted'}`}
                onClick={() => { const days = h.days.includes(n) ? h.days.filter((x) => x !== n) : [...h.days, n].sort(); if (days.length) change(i, { days }) }}>{d}</button>)}</div>
              <div className="grid grid-cols-4 gap-1">{(['anytime', 'morning', 'afternoon', 'evening'] as const).map((time) => <button key={time} type="button" aria-pressed={h.time === time} className={`min-h-10 rounded-[10px] text-[13px] capitalize ${h.time === time ? 'bg-accent text-white' : 'bg-tint text-muted'}`} onClick={() => change(i, { time })}>{time}</button>)}</div>
            </div>}
          </li>)}</ul>
          <div className="mt-2 flex gap-2"><input aria-label="Add your own habit" placeholder="Add your own habit" maxLength={60} value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addOwn() }} className={field} /><button type="button" className="btn btn-secondary min-h-12 px-4" onClick={addOwn}>Add</button></div>
          <label className={`${row} mt-3 flex items-center justify-between gap-3`}><span>Make this a Season<small className="block text-muted">Tracks these together for 30 days</small></span><input type="checkbox" className="size-6 accent-[var(--accent)]" checked={season} onChange={(e) => setSeason(e.target.checked)} /></label>
          {chosen.length > 8 && <p className="mt-3 text-sm text-muted" role="status">That’s a lot for one day. Start with a few.</p>}
          <button type="button" className="btn btn-primary mt-3 min-h-13 w-full" disabled={!chosen.length || busy} onClick={() => void apply()}>{`Add ${chosen.length} ${chosen.length === 1 ? 'habit' : 'habits'}`}</button>
          <button type="button" className="btn btn-secondary mt-2 min-h-13 w-full" disabled={!chosen.length || !open.name.trim()} onClick={save}>Save to My templates</button>
          {open.own && mine.some((m) => m.id === open.id) && <button type="button" className="mt-2 min-h-12 w-full font-semibold text-muted" onClick={remove}>Delete this template</button>}
        </>}
      </div>
    </div>, document.body)
}
