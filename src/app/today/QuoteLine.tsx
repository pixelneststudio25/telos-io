import { useCallback, useEffect, useRef, useState } from 'react'
import { m } from 'motion/react'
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
export function useQuote(faith = false): { quote: Quote | null; another: () => void } {
  const [bank, setBank] = useState(loadedQuotes)
  const [quote, setQuote] = useState<Quote | null>(null)
  useEffect(() => {
    if (bank) return
    let live = true
    void loadQuotes().then((b) => { if (live && b.length) setBank(b) })
    return () => { live = false }
  }, [bank])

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

/** The quote card under the greeting. Swipe it, or use the button, for another. Sizes are in rem, so large text scales it. */
export function QuoteLine({ quote, still, onAnother }: { quote: Quote; still: boolean; onAnother: () => void }) {
  const who = attribution(quote)
  const start = useRef<{ x: number; y: number } | null>(null)
  return (
    <div data-testid="quote-card" className="relative mt-3 touch-pan-y overflow-hidden rounded-card border border-[color-mix(in_srgb,var(--gold)_35%,transparent)] bg-[linear-gradient(150deg,color-mix(in_srgb,var(--gold)_12%,var(--surface)),var(--surface)_65%)] px-4 pb-1 pt-4"
      onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY } }}
      onPointerCancel={() => { start.current = null }}
      onPointerUp={(e) => {
        const from = start.current
        start.current = null
        if (from && Math.abs(e.clientX - from.x) > 48 && Math.abs(e.clientX - from.x) > Math.abs(e.clientY - from.y) * 1.5) onAnother()
      }}>
      <span aria-hidden="true" className="serif pointer-events-none absolute -top-2 right-3 text-[5rem] leading-none text-[color-mix(in_srgb,var(--gold)_30%,transparent)]">”</span>
      <div aria-live="polite">
        <m.figure key={quote.id} data-testid="quote" className="relative m-0 select-none" initial={still ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: still ? 0 : 0.35 }}>
          <blockquote className="serif m-0 pr-6 text-[1.25rem] leading-[1.4] text-ink">{who ? `“${quote.text}”` : quote.text}</blockquote>
          {who && <figcaption className="mt-2 text-[0.8125rem] font-semibold leading-5 text-muted">{who}</figcaption>}
        </m.figure>
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={onAnother} aria-label="Another quote" className="-mr-2 flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-semibold text-muted"><span aria-hidden="true" className="text-[1.125rem]">↻</span>Another</button>
      </div>
    </div>
  )
}

/** What Today renders. This whole file is its own chunk, so the first load carries none of the quote code. */
export function QuoteSlot({ still, faith }: { still: boolean; faith: boolean }) {
  const { quote, another } = useQuote(faith)
  return quote ? <QuoteLine quote={quote} still={still} onAnother={another} /> : null
}

/** Called by the shell during the splash: fetches this chunk and the bank so Today's quote is ready when Today first draws. */
export const preloadQuote = (): void => { void loadQuotes() }
