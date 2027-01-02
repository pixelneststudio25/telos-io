import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { attribution, dayPart, nextQuote, type Quote, type QuoteMemory } from '../../domain/quotes'
import { loadQuotes, loadedQuotes } from '../../lib/quoteBank'

const KEY = 'telos:quote'
/** Kept on this phone only. Without storage the rotation still works for as long as the app is open. */
let fallback: QuoteMemory | null = null
function read(): QuoteMemory | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as QuoteMemory | null
    return v && Array.isArray(v.seen) ? v : fallback
  } catch { return fallback }
}
function write(memory: QuoteMemory) {
  fallback = memory
  try { localStorage.setItem(KEY, JSON.stringify(memory)) } catch { /* private mode */ }
}
export const resetQuoteMemoryForTests = () => { fallback = null; try { localStorage.removeItem(KEY) } catch { /* none */ } }

/** The quote on show and a way to ask for another. Null while it is not wanted or the bank has not arrived. */
export function useQuote(faith: boolean, fit: (bank: readonly Quote[]) => readonly Quote[]): { quote: Quote | null; another: () => void } {
  const [all, setBank] = useState(loadedQuotes)
  const bank = useMemo(() => (all ? fit(all) : null), [all, fit])
  const [quote, setQuote] = useState<Quote | null>(null)
  useEffect(() => {
    if (all) return
    let live = true
    void loadQuotes().then((b) => { if (live && b.length) setBank(b) })
    return () => { live = false }
  }, [all])

  const turn = useCallback((another = false) => {
    if (!bank) return
    const now = Date.now()
    const next = nextQuote(bank, read(), { now, part: dayPart(new Date(now).getHours()), faith, another })
    if (next) write(next.memory)
    setQuote(next?.quote ?? null)
  }, [bank, faith])

  useEffect(() => {
    turn()
    // Leaving notes the time, so the hours away are counted from the last look. Coming back may bring a new one.
    const leave = () => { const m = read(); if (m) write({ ...m, at: Date.now() }) }
    const onVisibility = () => (document.visibilityState === 'hidden' ? leave() : turn())
    document.addEventListener('visibilitychange', onVisibility)
    return () => { document.removeEventListener('visibilitychange', onVisibility); if (document.visibilityState !== 'hidden') leave() }
  }, [turn])

  return { quote, another: () => turn(true) }
}

export const ROTATE_MS = 12_000
export const FADE_OUT_MS = 400
const FADE_IN_MS = 600
/** The button and the gap beside the words, plus a little spare. */
const BESIDE_PX = 52

/** The words as shown: a named author or a verse reference follows on the same line. */
const lineOf = (q: Quote): string => {
  const who = attribution(q)
  return who ? `“${q.text}” — ${who}` : q.text
}

/** Everyday quotes must fit one line; verses may take two. If too few fit (very large text), all are allowed and wrap. */
export function fitting(bank: readonly Quote[], room: number, measure: (s: string) => number): readonly Quote[] {
  if (room <= 0) return bank
  const fits = bank.filter((q) => measure(lineOf(q)) <= (q.faith ? room * 1.85 : room))
  return fits.filter((q) => !q.faith).length >= 10 ? fits : bank
}

function measurer(): ((s: string) => number) | null {
  try {
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return null
    const px = 0.9375 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)
    ctx.font = `italic 400 ${px}px "Newsreader Variable", Georgia, serif`
    return (s) => ctx.measureText(s).width
  } catch { return null }
}

/** One quiet line under the date. It changes every twelve seconds; the gold ring around the arrow shows when. */
export function QuoteLine({ quote, still, onAnother }: { quote: Quote; still: boolean; onAnother: () => void }) {
  const [leaving, setLeaving] = useState(false)
  const [held, setHeld] = useState(false)
  const [asked, setAsked] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const next = useRef(onAnother)
  next.current = onAnother

  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => { next.current(); setLeaving(false) }, FADE_OUT_MS)
    return () => clearTimeout(t)
  }, [leaving])

  const change = (byHand: boolean) => {
    setAsked(byHand)
    if (still) next.current()
    else setLeaving(true)
  }
  const release = () => { start.current = null; setHeld(false) }

  return (
    <div data-testid="quote-card" className="on-photo flex min-h-11 touch-pan-y select-none items-center gap-2"
      onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY }; setHeld(true) }}
      onPointerCancel={release}
      onPointerLeave={release}
      onPointerUp={(e) => {
        const from = start.current
        release()
        if (from && Math.abs(e.clientX - from.x) > 48 && Math.abs(e.clientX - from.x) > Math.abs(e.clientY - from.y) * 1.5) change(true)
      }}>
      {/* Read aloud only when the person asked for the change, not every ten seconds. */}
      <div aria-live={asked ? 'polite' : 'off'} className="min-w-0 flex-1">
        <figure key={quote.id} data-testid="quote" className={`m-0 ${still ? '' : 'quote-in'}`}
          style={still ? undefined : { opacity: leaving ? 0 : 1, transition: `opacity ${leaving ? FADE_OUT_MS : FADE_IN_MS}ms ease-in-out` }}>
          {quote.id === 'intention'
            ? <div data-testid="intention" className="border-l-2 border-gold pl-2.5"><span className="block text-[10px] font-semibold uppercase leading-4 tracking-[0.12em] text-gold">Your intention</span><blockquote className="serif m-0 line-clamp-2 text-[0.9375rem] italic leading-[1.3125rem] text-ink">{quote.text}</blockquote></div>
            : <blockquote className="serif m-0 text-[0.9375rem] italic leading-[1.3125rem] text-muted">{lineOf(quote)}</blockquote>}
        </figure>
      </div>
      <button type="button" onClick={() => change(true)} aria-label="Another quote" className="group -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="transition-transform duration-150 group-active:scale-90">
          <circle cx="14" cy="14" r="12" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.5" />
          {!still && <circle key={quote.id} data-testid="quote-ring" className="quote-ring" cx="14" cy="14" r="12" pathLength="100" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" transform="rotate(-90 14 14)"
            style={{ animationDuration: `${ROTATE_MS}ms`, animationPlayState: held ? 'paused' : 'running' }} onAnimationEnd={() => change(false)} />}
          <path key={`arrow-${quote.id}`} className={still ? undefined : 'quote-arrow'} d="M12 9.5l4.5 4.5-4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  )
}

/** The person's own intention takes every fifth turn. */
const EVERY = 5
let turns = 0
const SHOWN_KEY = 'telos:intention-day'
export const resetTurnsForTests = () => { turns = 0; try { localStorage.removeItem(SHOWN_KEY) } catch { /* none */ } }

/** True once a day. Where quotes stand still, this is how the intention gets seen at all. */
function firstToday(): boolean {
  const day = new Date().toDateString()
  try {
    if (localStorage.getItem(SHOWN_KEY) === day) return false
    localStorage.setItem(SHOWN_KEY, day)
    return true
  } catch { return false }
}

/** What Today renders. This whole file is its own chunk, so the first load carries none of the quote code. */
export function QuoteSlot({ still, faith, intention = '' }: { still: boolean; faith: boolean; intention?: string }) {
  const [mine, setMine] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; fonts: number }>({ width: 0, fonts: 0 })
  useLayoutEffect(() => {
    const read = () => setSize((s) => ({ ...s, width: box.current?.clientWidth ?? 0 }))
    read()
    window.addEventListener('resize', read)
    // Measure again once the real font is in, so the fit is judged with the letters that are drawn.
    void document.fonts?.load('italic 400 15px "Newsreader Variable"').then(() => setSize((s) => ({ ...s, fonts: 1 }))).catch(() => {})
    return () => window.removeEventListener('resize', read)
  }, [])
  const fit = useCallback((bank: readonly Quote[]) => {
    const measure = measurer()
    return measure ? fitting(bank, size.width - BESIDE_PX, measure) : bank
  }, [size])
  const { quote, another } = useQuote(faith, fit)
  useEffect(() => {
    if (!still || !intention) return
    const look = () => { if (document.visibilityState !== 'hidden' && firstToday()) setMine(true) }
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [still, intention])
  const advance = () => {
    if (mine) { setMine(false); another(); return }
    turns += 1
    if (intention && turns % EVERY === EVERY - 1) setMine(true)
    else another()
  }
  const shown: Quote | null = mine && intention && quote ? { ...quote, id: 'intention', text: intention, kind: 'original', faith: false } : quote
  return <div ref={box} className="mt-3 flex min-h-12 items-center">{shown && <div className="w-full"><QuoteLine quote={shown} still={still} onAnother={advance} /></div>}</div>
}

/** Called by the shell during the splash: fetches this chunk and the bank so Today's quote is ready when Today first draws. */
export const preloadQuote = (): void => { void loadQuotes() }
