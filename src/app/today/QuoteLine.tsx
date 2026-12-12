import { useEffect, useMemo, useState } from 'react'
import { m } from 'motion/react'
import { attribution, dayPart, pickQuote, type Quote } from '../../domain/quotes'
import { loadQuotes, loadedQuotes } from '../../lib/quoteBank'

/** Today's quote, or null while it is not wanted or the bank has not arrived. Looked up once per day and part of the day. */
export function useQuote(dayKey: string, wanted = true): Quote | null {
  const [bank, setBank] = useState(loadedQuotes)
  useEffect(() => {
    if (!wanted || bank) return
    let live = true
    void loadQuotes().then((b) => { if (live && b.length) setBank(b) })
    return () => { live = false }
  }, [wanted, bank])
  // The part of the day is read when the day changes or the screen opens, never on a timer, so nothing swaps while it is open.
  const part = useMemo(() => dayPart(new Date().getHours()), [dayKey]) // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (wanted && bank ? pickQuote(bank, dayKey, part) : null), [wanted, bank, dayKey, part])
}

/** One quiet line under the greeting, in the serif face. Quiet reward style shows it with no animation. */
export function QuoteLine({ quote, still }: { quote: Quote; still: boolean }) {
  const who = attribution(quote)
  return (
    <m.figure data-testid="quote" className="m-0 mt-3" initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: still ? 0 : 0.3 }}>
      <blockquote className="serif m-0 text-[17px] leading-6 text-muted">{who ? `“${quote.text}”` : quote.text}</blockquote>
      {who && <figcaption className="mt-1 text-[13px] leading-5 text-muted">{who}</figcaption>}
    </m.figure>
  )
}

/** What Today renders. This whole file is its own chunk, so the first load carries none of the quote code. */
export function QuoteSlot({ dayKey, still }: { dayKey: string; still: boolean }) {
  const quote = useQuote(dayKey)
  return quote ? <QuoteLine quote={quote} still={still} /> : null
}

/** Called by the shell during the splash: fetches this chunk and the bank so Today's quote is ready when Today first draws. */
export const preloadQuote = (): void => { void loadQuotes() }
