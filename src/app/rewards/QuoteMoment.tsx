import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CardPreview } from '../../components/CardPreview'
import { addDays } from '../../domain/dates'
import { dueOccasion, newSeason, occasionQuote, weekStartOf, type MomentMemory, type Occasion } from '../../domain/quoteMoments'
import { attribution, type Quote } from '../../domain/quotes'
import type { Data, DateKey } from '../../domain/types'
import { pushLayer } from '../../lib/backstack'
import { loadQuotes } from '../../lib/quoteBank'
import { cardArt, drawQuoteCard, type CardKind } from '../../lib/shareCard'
import { useStageTurn } from '../../lib/stage'
import { buildDay, makeCtx } from '../../domain/today'

const KEY = 'telos:moment'
/** Long enough for the tick, and on a perfect day for the summit picture, to finish first. */
const OPEN_DELAY_MS = 1800
const PERFECT_DELAY_MS = 4500

const SCENES: Record<Occasion, { art: CardKind; title: string }> = {
  perfect: { art: 'first-day', title: 'A perfect day' },
  return: { art: 'streak-7', title: 'Welcome back' },
  week: { art: 'first-week', title: 'A new week' },
  season: { art: 'season', title: 'A new Season' },
}

let fallback: MomentMemory = { seen: [] }
function read(): MomentMemory {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as MomentMemory | null
    return v && Array.isArray(v.seen) ? v : fallback
  } catch { return fallback }
}
function write(memory: MomentMemory) {
  fallback = memory
  try { localStorage.setItem(KEY, JSON.stringify(memory)) } catch { /* private mode */ }
}

function missedYesterday(data: Data, today: DateKey): boolean {
  const yesterday = addDays(today, -1)
  if (!data.logs.some((l) => l.date < yesterday)) return false
  if (data.logs.some((l) => l.date === today)) return false
  const view = buildDay(data, yesterday, today, makeCtx(data))
  return view.total > 0 && view.done === 0
}

export default function QuoteMomentHost({ data, today, perfect, blocked, ready, rewardFirst }: {
  data: Data; today: DateKey; perfect: boolean; blocked: boolean; ready: boolean
  /** Opens a waiting badge or level-up and returns true. It takes this day's place. */
  rewardFirst: () => boolean
}) {
  const [shown, setShown] = useState<{ occasion: Occasion; quote: Quote } | null>(null)
  const latest = useRef({ data, rewardFirst })
  latest.current = { data, rewardFirst }

  useEffect(() => {
    if (!ready || blocked || shown) return
    let live = true
    const timer = setTimeout(() => void loadQuotes().then((bank) => {
      if (!live || !bank.length || document.visibilityState === 'hidden') return
      const d = latest.current.data
      const memory = read()
      const { weekStart } = d.settings
      const week = weekStartOf(today, weekStart)
      const occasion = dueOccasion({ memory, today, weekStart, seasons: d.seasons, perfect, missed: missedYesterday(d, today) })
      if (!occasion) { if (!memory.week) write({ ...memory, week }); return }
      if (latest.current.rewardFirst()) { write({ ...memory, day: today, week }); return }
      const quote = occasionQuote(bank, occasion, !!d.settings.faithQuotes, memory.seen)
      if (!quote) return
      write({ day: today, week, season: newSeason(d.seasons, today)?.id ?? memory.season, seen: [...memory.seen.filter((id) => id !== quote.id), quote.id].slice(-200) })
      setShown({ occasion, quote })
    }), perfect ? PERFECT_DELAY_MS : OPEN_DELAY_MS)
    return () => { live = false; clearTimeout(timer) }
  }, [ready, blocked, shown, today, perfect, data.logs, data.seasons])

  return shown ? <QuoteScreen {...shown} userName={data.settings.name.trim() || undefined} onClose={() => setShown(null)} /> : null
}

function QuoteScreen(props: { occasion: Occasion; quote: Quote; userName?: string; onClose: () => void }) {
  return useStageTurn() ? <Screen {...props} /> : null
}

function Screen({ occasion, quote, userName, onClose }: { occasion: Occasion; quote: Quote; userName?: string; onClose: () => void }) {
  const [preview, setPreview] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const { art, title } = SCENES[occasion]
  const by = attribution(quote)

  useEffect(() => {
    if (preview) return
    const previous = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return }
      if (e.key !== 'Tab') return
      e.preventDefault()
      e.stopPropagation()
      const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('button') ?? [])
      const at = items.indexOf(document.activeElement as HTMLElement)
      items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
    }
    window.addEventListener('keydown', onKey, true)
    const release = pushLayer(() => close.current())
    return () => { window.removeEventListener('keydown', onKey, true); release(); previous?.focus?.() }
  }, [preview])

  if (preview) {
    return <CardPreview open onClose={() => setPreview(false)} title="Share this quote" kind={art}
      draw={(ctx, o, c) => drawQuoteCard(ctx, art, { text: quote.text, by, name: c.showName ? userName : undefined }, o)}
      hasName={!!userName} filename="telos-quote.png" message="From Telos" alt="Quote card" />
  }

  return createPortal(
    <div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-testid="quote-moment"
      className="moment fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-[#0B1220] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-center text-white outline-none">
      <img src={cardArt(art)} alt="" className="moment-art fixed inset-0 size-full object-cover" onError={(e) => { e.currentTarget.hidden = true }} />
      <div className="fixed inset-0 bg-[linear-gradient(to_bottom,rgb(6_12_26/0.35),rgb(6_12_26/0.75)_45%,rgb(6_12_26/0.96))]" />
      <div role="status" className="moment-words relative my-auto py-8">
        <p className="text-[0.9375rem] font-semibold text-[#E8C25A]">{title}</p>
        <blockquote className="serif mx-auto mt-4 max-w-md text-[1.875rem] leading-[1.35]">{quote.text}</blockquote>
        {by && <p className="mt-4 text-[0.875rem] font-semibold text-white/75">{by}</p>}
      </div>
      <div className="relative mx-auto grid w-full max-w-sm shrink-0 gap-2">
        <button type="button" onClick={onClose} className="h-14 rounded-control bg-white font-semibold text-[#0B1220]">Continue</button>
        <button type="button" onClick={() => setPreview(true)} className="h-12 rounded-control font-semibold text-white">Share this</button>
      </div>
    </div>,
    document.body,
  )
}
